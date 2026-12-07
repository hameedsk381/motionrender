// A 3D explainer short: a low-poly world (scene.tsx) the camera flies through, one spoken line per beat, bold captions in the upper third, and a small tag when a label
// helps. Edit reel.json (the lines and the camera for each) and scene.tsx (the world); run `mr reel build <dir> --draft`.
import { AbsoluteFill, Audio, Captions, Sequence, springValue, useCurrentFrame, type CaptionWordTiming } from 'motionrender/react';
import { CameraRig, ThreeCanvas, type CameraView } from 'motionrender/three';
import reel from './reel.json';
import timing from './reel.timing.json';
import World from './scene';

type Line = { say: string; tag?: string; camera: { from: CameraView; to?: CameraView } };
const lines = reel.lines as Line[];
const vertical = (reel.format ?? 'vertical') === 'vertical';
export const config = { id: reel.id ?? 'explainer3d', name: reel.title ?? 'Explainer', width: vertical ? 1080 : 1920, height: vertical ? 1920 : 1080, fps: timing.fps, durationInFrames: timing.totalFrames, background: '#8fcbff', export: { loudness: -14 } };

const clamp = (v: number) => Math.min(1, Math.max(0, v));
const smooth = (t: number) => t * t * (3 - 2 * t);
const mix = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
const BLEND = 14;   // frames at the start of a beat in which the camera flies on from where the last beat ended

function beatAt(frame: number) {
  let beat = timing.lines.findIndex(line => frame < line.start + line.frames);
  if (beat < 0) beat = timing.lines.length - 1;
  const line = timing.lines[beat]!;
  return { beat, progress: clamp((frame - line.start) / line.frames), since: frame - line.start };
}

/** Where the camera is at this frame: the beat's own move, blended in from the end of the previous beat so the flight is continuous across a cut. */
function viewAt(beat: number, progress: number, since: number): CameraView {
  const own = lines[beat]!.camera, e = smooth(progress);
  const view = (v: CameraView, w: CameraView | undefined, t: number): CameraView => ({ pos: mix(v.pos, (w ?? v).pos, t), look: mix(v.look, (w ?? v).look, t), fov: (v.fov ?? 50) + (((w ?? v).fov ?? v.fov ?? 50) - (v.fov ?? 50)) * t });
  const now = view(own.from, own.to, e);
  if (beat === 0 || since >= BLEND) return now;
  const before = lines[beat - 1]!.camera, last = before.to ?? before.from, k = smooth(since / BLEND);
  return view(last, now, k);
}

export default function Video() {
  const frame = useCurrentFrame(), { beat, progress, since } = beatAt(frame), view = viewAt(beat, progress, since), line = lines[beat]!;
  const tag = springValue({ frame: since, delay: 8, preset: 'bouncy' });
  return (
    <AbsoluteFill>
      {reel.music ? <Audio src={reel.music} volume={reel.musicVolume ?? 0.14} /> : null}
      <ThreeCanvas camera={{ position: view.pos, fov: view.fov ?? 50, near: 0.5, far: 600 }}>
        <World beat={beat} progress={progress} frame={frame} />
        <CameraRig from={view} t={0} />
      </ThreeCanvas>
      {lines.map((l, i) => {
        const t = timing.lines[i]!;
        return (
          <Sequence key={i} from={t.start} durationInFrames={t.frames}>
            <Audio src={t.audio} />
            <Captions words={t.words as CaptionWordTiming[]} maxWords={vertical ? 4 : 6} size={vertical ? 74 : 60} color="#f7fbff" highlight="#ffd23f" upcoming="#f7fbff" variant="pop" outline="#14304f" style={{ position: 'absolute', left: vertical ? 100 : 260, width: vertical ? 880 : 1400, top: vertical ? 330 : 120, fontFamily: `"${reel.font ?? 'Space Grotesk'}", "Noto Sans Telugu", sans-serif` }} />
          </Sequence>
        );
      })}
      {line.tag ? <div style={{ position: 'absolute', right: vertical ? 90 : 160, top: vertical ? 620 : 300, padding: '14px 32px', borderRadius: 40, background: '#ff8a1f', color: '#1b1209', fontFamily: `"${reel.font ?? 'Space Grotesk'}", sans-serif`, fontSize: 44, fontWeight: 800, lineHeight: 1.2, opacity: clamp(tag * 1.8), transform: `scale(${0.8 + 0.2 * tag})`, boxShadow: '0 12px 30px rgba(20,48,79,0.35)' }}>{line.tag}</div> : null}
    </AbsoluteFill>
  );
}
