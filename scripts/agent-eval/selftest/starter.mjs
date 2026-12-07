// A scripted "agent" for the harness's own check: it does what a good agent does with the shortest path (copy the starter, check it, render it). The harness must judge it a pass.
import { spawnSync } from 'node:child_process';
import { copyFileSync } from 'node:fs';
import { join } from 'node:path';

const run = args => { const done = spawnSync(process.execPath, [process.env.MR_CLI, ...args], { stdio: 'inherit' }); if (done.status !== 0) process.exit(done.status ?? 1); };
copyFileSync(join('node_modules', 'motionrender', 'starter-react', 'video.tsx'), 'video.tsx');
run(['make', 'video.tsx', '--every', '30']);
run(['make', 'video.tsx', '--final', '--output', 'out.mp4']);
console.log('Rendered the starter video as out.mp4.');
