// What the commands that used to assemble videos from ready-made blocks say now. MotionRender makes custom films only: every video is its own code.

export const blocksRemoved = 'Ready-made blocks were removed in 0.15: every video is now its own code. Have one written with mr agent "<brief>" (needs a model key), or start one yourself with mr init <dir> and edit video.tsx. A video already made of blocks still renders with motionrender@0.14.1: npx motionrender@0.14.1 render video.tsx --output out.mp4';

export const launchReelUsage = `mr launch-reel <url|image.png> [--name "Name"] [--brand "#38bdf8"] [--aspect 9:16|16:9|1:1] [--duration 15]
    [--tagline "Verified description"] [--cta "Your call to action"] [--shot screenshot.png] [--output-dir project]
    [--voice voice-name|--no-voice] [--provider name] [--model id] [--draft|--final|--render] [--out video.mp4]`;
export const stylesRemoved = 'The launch-reel styles (keynote, terminal, editorial, blueprint, neon, bento) and --engine were removed in 0.15: the film is now written for the product. Leave --style and --engine out; say how it should feel in --tagline or by editing video.tsx.';

const fixedScenes = (what: string) => `${what} removed in 0.15: every video is now its own code, and nothing is assembled from fixed scenes. Have one written with mr agent "<brief>" (needs a model key), or start one yourself with mr init <dir> and edit video.tsx. An older file still builds with motionrender@0.14.1: npx motionrender@0.14.1 make <file>`;
export const explainerRemoved = fixedScenes('Explainer scripts (explainer.json, mr explainer) were');
export const planRemoved = fixedScenes('Semantic video plans (video.plan.json, video.md, mr plan) were');
