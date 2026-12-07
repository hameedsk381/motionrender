# reel: a faceless short from a script

A faceless short has no one on camera: a voiceover, a new picture or clip every few seconds that acts out what is being said, and bold captions that follow the voice. `mr reel` builds that from one file.

## The loop

```
mr reel init my-reel --voice te-IN-ShrutiNeural     # reel.json (the script) and video.tsx; an English sample for any other voice
# put one picture or clip per line under my-reel/assets/, and name them in reel.json
mr reel build my-reel --draft                       # records the voice, then checks and renders a half-size draft
mr reel build my-reel --final                       # the finished video: my-reel/out.mp4
```

`mr reel voice my-reel` only records; `mr make my-reel/video.tsx` only checks. Lines already recorded with the same voice and words are reused, so changing a picture costs no new recording.

## reel.json

```json
{ "title": "…", "format": "vertical", "voice": "te-IN-ShrutiNeural", "rate": 8, "palette": "obsidian-ember", "font": "Space Grotesk", "music": "sfx:bed-calm", "cutSound": true,
  "lines": [ { "say": "what is spoken", "image": "assets/shot0.png" }, { "say": "…", "clip": "assets/shot1.mp4" }, { "say": "…", "illustration": "coin", "kicker": "SMALL LABEL", "title": "₹20" } ] }
```

- **say**: one idea, about 6 to 12 words. A line is a cut, so a new idea is a new line. Short lines keep a picture on screen for 2 to 4 seconds.
- **image** or **clip**: the picture for that line, filling the 9:16 frame. An image moves slowly (a push or drift that alternates line by line); a clip plays muted under the voice.
- **illustration** (with **kicker** and **title**): a drawn subject with big words, for lines that have no generated picture yet (`coin`, `bars`, `truck`, `person`, `phone`, `bolt` and more; see `mr guide pictures`). It makes a clean placeholder and a good number card.
- **palette**: a name from `mr palette`, so the captions and cards have a designed look. **format**: `vertical` (1080x1920, default) or `landscape`.

## The pictures

The engine does not generate them; it composes them. Make them in any tool (Midjourney, Leonardo, Kling, Runway, or `mr ai image "<prompt>" --out assets/shot0.png` with an image-capable provider) and save them under `assets/`.

- Make every picture in the same style (the same words in each prompt: "semi-realistic 3D, warm street light, shallow depth of field"), and the same character description when one person runs through the video.
- Ask for 9:16. A 2:3 picture also works: it is cropped to cover the frame, and the slow zoom needs a few percent of spare edge.
- Keep the lower third quiet: the captions sit there. Anything important belongs in the upper two thirds.
- For a clip, 3 to 6 seconds is plenty; it is cut to the length of its line.

## Telugu, Hindi and other Edge languages

- Pick the voice by locale: `te-IN-ShrutiNeural` and `te-IN-MohanNeural` for Telugu, `hi-IN-SwaraNeural` for Hindi, `ta-IN-PallaviNeural` for Tamil, and any other Edge voice name. It needs internet, no key.
- Write `say` in the language's own script. The captions follow the word times the voice returns.
- Telugu text is drawn with a bundled Noto Sans Telugu from the usual families (Space Grotesk, Inter, Manrope, DM Sans, Archivo, Syne), so it renders the same on Windows, Linux and Docker. Other Indic scripts fall back to the machine's own font until one is added.
- Have a native speaker read the script before publishing: tone and idiom are not something a check can judge. Check every figure against its source (`mr facts`) and say the source on screen.

## Captions

Bold, 3 words a line in vertical, the word being said in the accent colour and popping in (`<Captions variant="pop" outline={…}>`). They sit inside the platform safe zone (y 1060 to 1250 on 1080x1920). Keep pictures calm behind them: the outline helps, but a busy bottom third still costs readability.

## A 3D explainer: a low-poly world the camera flies through

`mr reel init my-explainer --template 3d` starts a different kind of reel: no pictures to find, the world is code. `scene.tsx` is plain JSX built from the low-poly kit (`Box`, `Cylinder`, `Ball`, `House`, `Tree`, `Person`, `Rope`, `DayLight`, `Sky`, `Ground`, all from `motionrender/three`), and `reel.json` gives each spoken line a camera move (`camera.from` and `camera.to`: a position, a point to look at, a field of view). Install `@react-three/fiber` and `three` next to it.

- **One beat per line.** `scene.tsx` gets `beat` (which line) and `progress` (0 to 1 through it): show what the beat needs, and move things by `progress`. Nothing may use `Math.random()` or the clock.
- **The camera is continuous.** Each beat starts by flying on from where the last one ended (14 frames), so a cut is a camera move. Alternate close detail and wide establishing shots.
- **Tell it as a chain of problems and fixes.** Start with the simplest version that works (a bucket on a rope), then show why it is not enough, then the part that fixes it. One focal object per beat.
- **A label when it helps.** `"tag": "safety brake"` on a line shows an orange tag; use a number tag for a figure that matters.
- **Cost.** Each frame is a real 3D render: about 12 s of render time per second of video on a laptop. Check with `mr reel build my-explainer --draft` first.
- **Limits.** The look is flat-shaded blocks and cylinders: good for machines, buildings, pipes and simple people. Organic shapes, faces and detailed textures are out of reach; for those use pictures or clips (the default template).
