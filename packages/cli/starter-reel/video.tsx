// A faceless short: one picture (or clip) per spoken line, a voiceover, and bold word-by-word captions. Edit reel.json (the lines, the pictures, the look), run
// `mr reel voice` to record the narration, then `mr make video.tsx`. Nothing here needs editing for an ordinary reel.
import { AbsoluteFill, Audio, Backdrop, Captions, Illustration, KenBurns, Sequence, Video, palette, springValue, useCurrentFrame, type CaptionWordTiming } from 'motionrender/react';
import reel from './reel.json';
import timing from './reel.timing.json';

type Line = { say: string; image?: string; clip?: string; illustration?: string; title?: string; kicker?: string };
const lines = reel.lines as Line[];
const vertical = (reel.format ?? 'vertical') === 'vertical';
const WIDTH = vertical ? 1080 : 1920, HEIGHT = vertical ? 1920 : 1080;
const p = palette(reel.palette ?? 'obsidian-ember');
const display = `"${reel.font ?? 'Space Grotesk'}", "Noto Sans Telugu", sans-serif`;
const clips = lines.flatMap((line, i) => (line.clip ? [{ id: `clip${i}`, type: 'video', src: line.clip }] : []));
const images = lines.flatMap((line, i) => (line.image ? [{ id: `shot${i}`, type: 'image', src: line.image }] : []));

export const config = {
  id: reel.id ?? 'reel', name: reel.title ?? 'Reel', width: WIDTH, height: HEIGHT, fps: timing.fps, durationInFrames: timing.totalFrames, background: p.bg,
  export: { loudness: -14 }, assets: [...images, ...clips],
};

// Where the captions sit: inside the platform safe zone (clear of the app's buttons and caption bar).
const CAPTION = vertical ? { left: 120, width: 800, top: 1060, size: 76 } : { left: 260, width: 1400, top: 840, size: 64 };

function Visual({ line, index, frames }: { line: Line; index: number; frames: number }) {
  const f = useCurrentFrame();
  if (line.image) {
    // Alternate the move so neighbouring shots do not push the same way.
    const dir = index % 4;
    return <KenBurns src={`shot${index}`} frames={frames} from={dir % 2 ? 1.2 : 1.05} to={dir % 2 ? 1.05 : 1.2} fromX={dir < 2 ? -2 : 2} toX={dir < 2 ? 2 : -2} fromY={dir === 1 || dir === 2 ? 1.5 : -1.5} toY={dir === 1 || dir === 2 ? -1.5 : 1.5} />;
  }
  if (line.clip) return <Video src={`clip${index}`} muted objectFit="cover" />;
  const pop = springValue({ frame: f, delay: 2, preset: 'bouncy' }), text = springValue({ frame: f, delay: 6, preset: 'snappy' });
  return (
    <AbsoluteFill style={{ alignItems: 'center', justifyContent: 'flex-start', paddingTop: vertical ? 230 : 90 }}>
      {line.illustration ? <div style={{ opacity: Math.min(1, pop * 1.6), transform: `scale(${0.8 + 0.2 * pop})` }}><Illustration name={line.illustration} size={vertical ? 440 : 360} color={p.accent} ink={p.text} paper={p.surface} delay={2} /></div> : null}
      {line.kicker ? <div style={{ marginTop: 24, fontFamily: display, fontSize: 36, fontWeight: 700, lineHeight: 1.3, letterSpacing: 6, color: p.brand, opacity: Math.min(1, text * 1.6) }}>{line.kicker}</div> : null}
      {line.title ? <div style={{ marginTop: 12, fontFamily: display, fontSize: vertical ? 104 : 88, fontWeight: 800, lineHeight: 1.2, color: p.text, textAlign: 'center', opacity: Math.min(1, text * 1.6), transform: `translateY(${(1 - text) * 30}px)` }}>{line.title}</div> : null}
    </AbsoluteFill>
  );
}

export default function Video_() {
  const f = useCurrentFrame();
  const musicVolume = reel.musicVolume ?? 0.18;
  return (
    <AbsoluteFill style={{ color: p.text, fontFamily: display }}>
      <Backdrop palette={p} />
      {reel.music ? <Audio src={reel.music} volume={musicVolume} /> : null}
      {lines.map((line, i) => {
        const t = timing.lines[i]!, cutting = i > 0;
        return (
          <Sequence key={i} from={t.start} durationInFrames={t.frames} fadeIn={cutting ? 5 : 0}>
            {cutting && reel.cutSound !== false ? <Sequence from={0} durationInFrames={20}><Audio src="sfx:whoosh" volume={0.22} /></Sequence> : null}
            <Audio src={t.audio} />
            <Visual line={line} index={i} frames={t.frames} />
            {line.image || line.clip ? <AbsoluteFill style={{ background: `linear-gradient(to top, ${p.bg} 4%, transparent 42%), linear-gradient(to bottom, ${p.bg} 0%, transparent 20%)`, opacity: 0.9 }} /> : null}
            <Captions words={t.words as CaptionWordTiming[]} maxWords={vertical ? 3 : 5} size={CAPTION.size} color={p.text} highlight={p.accent} upcoming={p.text} variant="pop" outline={p.bg} style={{ position: 'absolute', left: CAPTION.left, width: CAPTION.width, top: CAPTION.top, fontFamily: display }} />
          </Sequence>
        );
      })}
    </AbsoluteFill>
  );
}
