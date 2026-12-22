// The handbook's master prompt as a script: one 30-second vertical video (900 frames at 30 fps) made of the fx-* effect blocks over your footage.
//   npx tsx examples/effects-demo/build.mjs path/to/clip.mp4
// writes a video made of blocks (props.json and video.tsx) into examples/effects-demo/out/. Then:
//   mr make examples/effects-demo/out/video.tsx    and    mr render examples/effects-demo/out/video.tsx --output out.mp4
import { copyFile, mkdir } from 'node:fs/promises';
import { basename, dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { writeBlockProject } from '../../packages/cli/src/block-project.ts';

const clip = process.argv[2];
if (!clip) throw new Error('Usage: npx tsx examples/effects-demo/build.mjs path/to/clip.mp4');
const out = join(dirname(fileURLToPath(import.meta.url)), 'out'), footage = basename(clip);
await mkdir(out, { recursive: true });
await copyFile(resolve(clip), join(out, footage));

// Scenes play one after another (300 + 90 + 120 + 180 + 90 + 120 = 900 frames). Overlays sit over them from the video frame given in `at`.
// Scene effects such as fx-stats-split bring their own copy of the footage.
const project = {
  theme: 'navy',
  scenes: [
    { id: 'footage-a', block: 'footage', frames: 300, props: { src: footage } },
    { id: 'stats', block: 'fx-stats-split', frames: 90, props: { footage, heading: 'MOTION GRAPHICS', sub: 'Powered by MotionRender', note: 'DEMO DATA' } },
    { id: 'spotlight', block: 'fx-spotlight', frames: 120, props: { footage } },
    { id: 'footage-b', block: 'footage', frames: 180, props: { src: footage, trim: 300 } },
    { id: 'gallery', block: 'fx-gallery', frames: 90 },
    { id: 'cta', block: 'fx-cta-card', frames: 120, props: { footage, line1: 'CREATE WITHOUT LIMITS.', line2: 'POWERED BY MOTIONRENDER.', line3: 'BUILD. COMPOSE. RENDER.' } },
  ],
  overlays: [
    { block: 'fx-command-bridge', at: 0, frames: 60, props: { command: '/create video', message: '36 CREATIVE EFFECTS AVAILABLE' } },
    { block: 'fx-glass-cards', at: 60, frames: 60 },
    { block: 'fx-duo-title', at: 120, frames: 90, props: { line1: 'ONE VIDEO.', line2: '36 EFFECTS.', line3: 'POWERED BY OVE.' } },
    { block: 'fx-icon-orbit', at: 210, frames: 90 },
    { block: 'fx-checklist', at: 510, frames: 90 },
    { block: 'fx-timeline', at: 600, frames: 90, props: { heading: 'ONE COMPOSITION. COMPLETE CONTROL.' } },
  ],
};
await writeBlockProject(out, project, { width: 1080, height: 1920, fps: 30, name: 'effects-demo', force: true, skill: false });
console.log(`Wrote ${join(out, 'video.tsx')} and props.json: 1080x1920, 900 frames, ${project.scenes.length} scenes, ${project.overlays.length} overlays`);
