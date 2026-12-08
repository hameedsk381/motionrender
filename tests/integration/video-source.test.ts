import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { copyFile, mkdir, mkdtemp, rm, stat, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { makeReport, makeVideo } from '../../packages/cli/src/make';
import { starterReactDir } from '../../packages/cli/src/init';

// The one-call loop on a video written as code: `make video.tsx` builds it, reviews it and draws the contact sheet, with no composition.json in the project.
let dir = '';
beforeAll(async () => { dir = await mkdtemp(join(tmpdir(), 'ove-source-')); await copyFile(join(starterReactDir, 'video.tsx'), join(dir, 'video.tsx')); });
afterAll(() => rm(dir, { recursive: true, force: true }));

describe('make on a video source', () => {
  it('builds the .tsx, reviews it and draws one contact sheet, keeping its work in .motionrender', async () => {
    const result = await makeVideo({ file: join(dir, 'video.tsx'), every: 30 });
    expect(result.ok, makeReport(result)).toBe(true);
    expect(result.kind).toBe('source');
    expect(result.composition).toBe(join(dir, 'video.tsx'));   // what was built is the .tsx itself
    expect(existsSync(join(dir, '.motionrender', 'composition.json'))).toBe(false);
    expect(existsSync(join(dir, '.motionrender', 'manifest.json'))).toBe(true);
    expect(result.summary).toMatchObject({ width: 1920, height: 1080, seconds: 10 });
    expect((await stat(result.review!.sheet)).size).toBeGreaterThan(10_000);
    expect(existsSync(join(dir, 'composition.json'))).toBe(false);
    expect(makeReport(result)).toMatch(/Contact sheet of the whole video/);
  }, 240_000);

  it('renders a quick draft from it when asked', async () => {
    const result = await makeVideo({ file: join(dir, 'video.tsx'), every: 60, render: 'draft' });
    expect(result.ok).toBe(true);
    expect(result.video).toMatchObject({ draft: true });
    expect((await stat(result.video!.output)).size).toBeGreaterThan(1_000);
  }, 360_000);
});

// A picture the project does not hold renders as nothing and nothing else says so: the review has to.
describe('make on a video with a picture', () => {
  const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
  const video = (assets: string) => `import { AbsoluteFill, Img } from 'motionrender/react';
export const config = { id: 'pic', width: 540, height: 960, fps: 30, durationInFrames: 30, background: '#ffffff', export: { loudness: -16 }${assets} };
export default function Video() { return <AbsoluteFill><Img src="${assets ? 'pic' : 'assets/pic.png'}" style={{ width: '100%', height: '100%' }} /></AbsoluteFill>; }
`;
  const project = async (name: string, assets: string) => {
    const root = join(dir, name);
    await mkdir(join(root, 'assets'), { recursive: true });
    await writeFile(join(root, 'assets', 'pic.png'), PNG);
    await writeFile(join(root, 'video.tsx'), video(assets));
    return join(root, 'video.tsx');
  };

  it('reports a picture that is used but not declared in config.assets', async () => {
    const result = await makeVideo({ file: await project('undeclared', ''), every: 30 });
    expect(result.ok).toBe(false);
    expect(makeReport(result)).toMatch(/The picture "assets\/pic\.png" did not load.*config\.assets/);
  }, 240_000);

  it('is quiet about a picture that is declared and used by its id', async () => {
    const result = await makeVideo({ file: await project('declared', ", assets: [{ id: 'pic', type: 'image', src: 'assets/pic.png' }]"), every: 30 });
    expect(makeReport(result)).not.toMatch(/did not load/);
  }, 240_000);
});

// A video can pass every other check and still look empty: the review says how much of the usable height the picture fills.
describe('make on a video that fills little of the frame', () => {
  const film = (body: string) => `import { AbsoluteFill } from 'motionrender/react';
export const config = { id: 'fill', width: 540, height: 960, fps: 30, durationInFrames: 120, background: '#f4efe4', export: { loudness: -16 } };
export default function Video() { return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', color: '#1b1b1b' }}>${body}</AbsoluteFill>; }
`;
  const project = async (name: string, body: string) => { const root = join(dir, name); await mkdir(root, { recursive: true }); await writeFile(join(root, 'video.tsx'), film(body)); return join(root, 'video.tsx'); };

  it('notes a picture that uses only a small part of the usable height', async () => {
    const result = await makeVideo({ file: await project('sparse', `<div style={{ position: 'absolute', left: 40, top: 200, fontSize: 56, fontWeight: 700, lineHeight: 1.2 }}>A small title</div>`), every: 15 });
    expect(makeReport(result)).toMatch(/note .*fills only about \d+% of the usable height/);
  }, 240_000);

  it('is quiet about a picture that fills it', async () => {
    const body = `<div style={{ position: 'absolute', left: 40, top: 100, fontSize: 64, fontWeight: 700, lineHeight: 1.2 }}>A title that opens the frame</div><div style={{ position: 'absolute', left: 40, top: 400, width: 460, height: 340, background: '#c8402b' }} /><div style={{ position: 'absolute', left: 40, top: 760, fontSize: 56, fontWeight: 700, lineHeight: 1.2 }}>and a closing line</div>`;
    const result = await makeVideo({ file: await project('full', body), every: 15 });
    expect(makeReport(result)).not.toMatch(/fills only about/);
  }, 240_000);
});

// Frame 0 is often the thumbnail: the review says when it is only the background.
describe('make on a video whose first frame is empty', () => {
  const film = (body: string) => `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'first', width: 540, height: 960, fps: 30, durationInFrames: 90, background: '#f4efe4', export: { loudness: -16 } };
export default function Video() { const frame = useCurrentFrame(); return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', color: '#1b1b1b' }}>${body}</AbsoluteFill>; }
`;
  const project = async (name: string, body: string) => { const root = join(dir, name); await mkdir(root, { recursive: true }); await writeFile(join(root, 'video.tsx'), film(body)); return join(root, 'video.tsx'); };
  const title = (opacity: string) => `<div style={{ position: 'absolute', left: 40, top: 360, fontSize: 64, fontWeight: 700, lineHeight: 1.2, opacity: ${opacity} }}>The hero is here</div>`;

  it('notes a first frame that is only the background', async () => {
    const result = await makeVideo({ file: await project('empty-first', title('frame < 12 ? 0 : 1')), every: 15 });
    expect(makeReport(result)).toMatch(/note .*Frame 0 is only the background/);
  }, 240_000);

  it('is quiet when the hero is already in view on frame 0', async () => {
    const result = await makeVideo({ file: await project('full-first', title('1')), every: 15 });
    expect(makeReport(result)).not.toMatch(/Frame 0 is only the background/);
  }, 240_000);
});

// Motion assertions: requirements a video declares about its own timeline in video.motion.json, judged by the review on the real frames.
describe('make with motion assertions', () => {
  const film = `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'motion', width: 540, height: 960, fps: 30, durationInFrames: 120, background: '#f4efe4', export: { loudness: -16 } };
export default function Video() { const f = useCurrentFrame(); const t = { position: 'absolute' as const, fontSize: 56, fontWeight: 700, lineHeight: 1.2, left: 40 };
  return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', color: '#1b1b1b' }}>
    <div style={{ ...t, top: 120 }}>Early title</div>
    <div style={{ ...t, top: 360, opacity: f < 45 ? 0 : 1 }}>Late title</div>
    <div style={{ ...t, top: 600, left: 40 + f * 7 }}>Slider text</div>
  </AbsoluteFill>; }
`;
  const project = async (name: string, assertions: object[], source = film) => {
    const root = join(dir, name); await mkdir(root, { recursive: true });
    await writeFile(join(root, 'video.tsx'), source); await writeFile(join(root, 'video.motion.json'), JSON.stringify({ assertions }));
    return join(root, 'video.tsx');
  };

  it('is quiet when every assertion holds, and says it checked them', async () => {
    const result = await makeVideo({ file: await project('holds', [{ appearsBy: { text: 'Early title', seconds: 0.5 } }, { before: { first: 'Early title', then: 'Late title' } }]), every: 15 });
    expect(makeReport(result)).not.toMatch(/must be in view by|must come before|leaves the frame at|is never in view/);   // (the film's slider runs off the edge on purpose, which the ordinary review reports)
    expect(makeReport(result)).toMatch(/Checking 2 motion assertions from video\.motion\.json/);
  }, 240_000);

  it('fails an appearsBy deadline, an order that is the wrong way round, and text that leaves the frame', async () => {
    const result = await makeVideo({ file: await project('breaks', [{ appearsBy: { text: 'Late title', seconds: 1 } }, { before: { first: 'Late title', then: 'Early title' } }, { staysInFrame: { text: 'Slider text' } }]), every: 15 });
    const report = makeReport(result);
    expect(result.ok).toBe(false);
    expect(report).toMatch(/"Late title" must be in view by 1\.0 s but first is at 1\.\d s/);
    expect(report).toMatch(/"Late title" must come before "Early title"/);
    expect(report).toMatch(/"Slider text" leaves the frame at \d\.\d s/);
  }, 240_000);

  it('fails a picture that stands still for longer than allowed', async () => {
    const still = film.replace('left: 40 + f * 7', 'left: 40').replace("opacity: f < 45 ? 0 : 1", 'opacity: 1');
    const result = await makeVideo({ file: await project('still', [{ keepsMoving: { from: 0.5, to: 3.5, every: 1 } }], still), every: 15 });
    expect(makeReport(result)).toMatch(/The picture does not change from .* longer than the 1 s allowed/);
  }, 240_000);

  it('names what is wrong with a motion file instead of ignoring it', async () => {
    const source = await project('bad', [{ appearsBy: { text: 'Early title' } }]);
    expect(makeReport(await makeVideo({ file: source, every: 30 }))).toMatch(/Motion assertions not used: motion assertion 1: appearsBy needs either "seconds" or "frame"/);
  }, 240_000);
});

// Two checks learned from HyperFrames: a hidden round-capped stroke can still paint a dot, and `strict` keeps text clear of TikTok, Reels and Shorts together.
describe('make: the dot lint and the strict safe zone', () => {
  const film = (body: string) => `import { AbsoluteFill } from 'motionrender/react';
export const config = { id: 'dots', width: 540, height: 960, fps: 30, durationInFrames: 60, background: '#f4efe4', export: { loudness: -16 } };
export default function Video() { return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', color: '#1b1b1b' }}>${body}</AbsoluteFill>; }
`;
  const project = async (name: string, body: string) => { const root = join(dir, name); await mkdir(root, { recursive: true }); await writeFile(join(root, 'video.tsx'), film(body)); return join(root, 'video.tsx'); };
  const stroke = (dash: string, offset: string) => `<svg width={540} height={400} style={{ position: 'absolute', left: 0, top: 200 }}><path d="M40 40 L300 300" fill="none" stroke="#1b1b1b" strokeWidth={10} strokeLinecap="round" pathLength={1} strokeDasharray=${dash} strokeDashoffset=${offset} /></svg><div style={{ position: 'absolute', left: 40, top: 120, fontSize: 56, fontWeight: 700, lineHeight: 1.2 }}>A title in view</div>`;

  it('warns about a hidden round-capped stroke whose gap is only as long as the path', async () => {
    const result = await makeVideo({ file: await project('dot', stroke('{1}', '{1}')), every: 30 });
    expect(makeReport(result)).toMatch(/warn .*The stroke path is hidden with a dash as long as its path.*round cap can still paint a dot/);
  }, 240_000);

  it('is quiet when the gap is longer than the path', async () => {
    const result = await makeVideo({ file: await project('nodot', stroke('"1 1.2"', '{1.1}')), every: 30 });
    expect(makeReport(result)).not.toMatch(/round cap can still paint a dot/);
  }, 240_000);

  it('strict keeps text out of the lower 35% of a vertical frame, where social allows it', async () => {
    const low = `<div style={{ position: 'absolute', left: 40, top: 660, fontSize: 56, fontWeight: 700, lineHeight: 1.2 }}>Low caption text</div>`;
    const file = await project('zone', low);
    expect(makeReport(await makeVideo({ file, every: 30 }))).not.toMatch(/bottom UI band/);
    expect(makeReport(await makeVideo({ file, every: 30, safeZone: 'strict' }))).toMatch(/bottom UI band/);
  }, 480_000);
});

// A text's id follows what it says, not its position among the page's text: lines that come and go above a steady label must not make it look like a new text every time
// (which gave false "readable for about 1.0 s" warnings on labels that stayed on screen for seconds).
describe('make: steady labels under changing text', () => {
  it('does not warn that a label seen for seconds is only readable for one sample', async () => {
    const root = join(dir, 'steady'); await mkdir(root, { recursive: true });
    await writeFile(join(root, 'video.tsx'), `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'steady', width: 540, height: 960, fps: 30, durationInFrames: 150, background: '#f4efe4', export: { loudness: -16 } };
export default function Video() { const f = useCurrentFrame(); const s = { position: 'absolute' as const, left: 40, fontSize: 40, fontWeight: 700, lineHeight: 1.2 };
  return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', color: '#1b1b1b' }}>
    {f % 30 < 15 ? <div style={{ ...s, top: 120 }}>A caption line</div> : null}
    {f < 80 ? <div style={{ ...s, top: 400 }}>the label stays seconds</div> : null}
    <div style={{ ...s, top: 700, left: 40 + f }}>always moving along</div>
  </AbsoluteFill>; }
`);
    const result = await makeVideo({ file: join(root, 'video.tsx'), every: 15 });
    expect(makeReport(result)).not.toMatch(/"the label stays seconds" is readable for about/);
  }, 240_000);
});

describe('make: a typeset formula is one text', () => {
  it('does not count each glyph of a KaTeX formula as a headline-size text', async () => {
    const root = join(dir, 'formula'); await mkdir(root, { recursive: true });
    await writeFile(join(root, 'video.tsx'), `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'formula', width: 1280, height: 720, fps: 30, durationInFrames: 90, background: '#0b1428', export: { loudness: -16 } };
export default function Video() { const f = useCurrentFrame();
  return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', color: '#f1efe8' }}>
    <div style={{ position: 'absolute', left: 60 + f, top: 60, fontSize: 80, fontWeight: 700, lineHeight: 1.2 }}>Maths</div>
    <div className="katex-html" style={{ position: 'absolute', left: 60, top: 300, display: 'flex', gap: 24, fontSize: 96, lineHeight: 1.2 }}>
      {['E', '=', 'm', 'c', '2', '+', 'x'].map((glyph, i) => <span key={i}>{glyph}</span>)}
    </div>
  </AbsoluteFill>; }
`);
    const result = await makeVideo({ file: join(root, 'video.tsx'), every: 15 });
    expect(makeReport(result)).not.toMatch(/headline-size texts at once/);
  }, 240_000);
});

describe('make: colour craft', () => {
  const video = (ground: string, text: string, extra = '') => `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'colour', width: 540, height: 960, fps: 30, durationInFrames: 90, background: '${ground}', export: { loudness: -16 } };
export default function Video() { const f = useCurrentFrame(); const s = { position: 'absolute' as const, left: 40 + f, fontSize: 48, fontWeight: 700, lineHeight: 1.2 };
  return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif' }}>
    <div style={{ ...s, top: 200, color: '${text}' }}>A clear headline</div>${extra}
  </AbsoluteFill>; }
`;
  it('flags pure white text on a pure black ground', async () => {
    const root = join(dir, 'pure'); await mkdir(root, { recursive: true });
    await writeFile(join(root, 'video.tsx'), video('#000000', '#ffffff'));
    expect(makeReport(await makeVideo({ file: join(root, 'video.tsx'), every: 15 }))).toMatch(/warn .*Pure white text/);
  }, 240_000);
  it('flags a pure black ground even when the text is tinted', async () => {
    const root = join(dir, 'pureground'); await mkdir(root, { recursive: true });
    await writeFile(join(root, 'video.tsx'), video('#000', '#f1efe8'));
    expect(makeReport(await makeVideo({ file: join(root, 'video.tsx'), every: 15 }))).toMatch(/warn .*A pure black ground/);
  }, 240_000);
  it('flags four unrelated hues in the text, and stays quiet for a tinted ground, off-white text and one accent', async () => {
    const root = join(dir, 'hues'); await mkdir(root, { recursive: true });
    const lines = ['#ff3b30', '#34c759', '#0a84ff', '#bf5af2'].map((c, i) => `\n    <div style={{ ...s, top: ${300 + i * 90}, color: '${c}' }}>Line number ${i}</div>`).join('');
    await writeFile(join(root, 'video.tsx'), video('#0e1626', '#f1efe8', lines));
    expect(makeReport(await makeVideo({ file: join(root, 'video.tsx'), every: 15 }))).toMatch(/warn .*4 different hues in the text colours/);
    const calm = join(dir, 'calm'); await mkdir(calm, { recursive: true });
    await writeFile(join(calm, 'video.tsx'), video('#0e1626', '#f1efe8', `\n    <div style={{ ...s, top: 320, color: '#ffb020' }}>One accent line</div>`));
    const report = makeReport(await makeVideo({ file: join(calm, 'video.tsx'), every: 15 }));
    expect(report).not.toMatch(/Pure (white|black)|A pure|different hues/);
  }, 240_000);
});

describe('make: one piece of text, and contrast on the ground', () => {
  it('does not report a coloured word inside a heading, or a number and its unit, as separate or overlapping texts', async () => {
    const root = join(dir, 'pieces'); await mkdir(root, { recursive: true });
    await writeFile(join(root, 'video.tsx'), `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'pieces', width: 1080, height: 1920, fps: 30, durationInFrames: 90, background: '#0a0e17', export: { loudness: -14 } };
export default function Video() { const f = useCurrentFrame(), n = 100 + f;
  return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif', color: '#eff2f9' }}>
    <div style={{ position: 'absolute', left: 120, width: 840, top: 330 + f * 0.5, fontSize: 96, fontWeight: 700, lineHeight: 1.12 }}>What happens when you pay with <span style={{ color: '#ffb020' }}>UPI</span>?</div>
    <div style={{ position: 'absolute', left: 120, top: 760, fontSize: 128, fontWeight: 700, lineHeight: 1.1, color: '#ffb020', whiteSpace: 'nowrap' }}>{n} billion+</div>
  </AbsoluteFill>; }
`);
    const report = makeReport(await makeVideo({ file: join(root, 'video.tsx'), every: 15 }));
    expect(report).not.toMatch(/overlaps/);
    expect(report).not.toMatch(/headline-size texts at once/);
  }, 240_000);
  it('measures text with no background of its own against the video ground', async () => {
    const root = join(dir, 'ground'); await mkdir(root, { recursive: true });
    await writeFile(join(root, 'video.tsx'), `import { AbsoluteFill, useCurrentFrame } from 'motionrender/react';
export const config = { id: 'ground', width: 1080, height: 1920, fps: 30, durationInFrames: 90, background: '#0a0e17', export: { loudness: -14 } };
export default function Video() { const f = useCurrentFrame();
  return <AbsoluteFill style={{ fontFamily: 'Inter, sans-serif' }}>
    <div style={{ position: 'absolute', left: 120 + f, top: 600, fontSize: 40, fontWeight: 600, lineHeight: 1.3, color: '#2a3040' }}>Barely there on the ground</div>
  </AbsoluteFill>; }
`);
    expect(makeReport(await makeVideo({ file: join(root, 'video.tsx'), every: 15 }))).toMatch(/"Barely there on the ground" has 1\.\d+:1 contrast against the colour behind it/);
  }, 240_000);
});
