---
name: ove-footage
description: Prepare recorded footage before it goes into a MotionRender film, and make delivery versions of a finished one (smaller file, GIF, joined clips), with the external ffmpeg-skill program. Use for noise and hum, pauses, cropping to a face, trimming, file size limits, GIFs and joining videos. For a captioned edit of a talk use ove-talking-head-editor; to make the film itself write a video.tsx.
---

# Footage in, versions out

[ffmpeg-skill](https://github.com/kajisho5/ffmpeg-skill) (MIT) is a separate command-line editor: one call makes the change with FFmpeg on this computer, then checks the file it wrote. MotionRender makes the film; this handles the clip before it and the copies after it. No account, no key, no Python.

```bash
npx -y ffmpeg-skill@5.6.7 --version
```

- **Ask the user before the first run:** `npx` downloads the program from npm (about 40 MB). Use this version, which these commands were tried with, unless the user wants another.
- **Do not run its `setup`** unless the user asks: it writes to their agents' skill folders and may install FFmpeg.
- It keeps a cache of what it has analysed, which can hold words and face positions. For private footage set `FFMPEG_SKILL_CACHE=off` first.
- Open only files the user gave you. For media from strangers its own notes ask for a sandbox.

Below, `ffmpeg-skill` stands for `npx -y ffmpeg-skill@5.6.7`. `ffmpeg-skill edit --help` lists every option.

## Before the film: prepare a clip

```bash
ffmpeg-skill look talk.mp4 --strip                                              # the whole clip in one picture
ffmpeg-skill edit talk.mp4 -o assets/talk.mp4 --from 0:12 --to 0:34 --clean --lufs -16
ffmpeg-skill edit talk.mp4 -o assets/talk.mp4 --frame 9:16 --no-pauses           # upright, following the face
```

Then use the result like any clip: declare it in `config.assets` and place it with `<Video>`.

- Put every change in **one** call: the picture is encoded once. Always write to a new file; keep the original.
- Read the answer. "face coverage 26 of 43" means the crop was guessed for the rest: look at stills there, or place it with `--focus left`.
- `--no-pauses` finds quiet. With street noise behind the voice it may find none; say so instead of claiming the pauses are gone.
- Cut a clip here only to choose the part you need. Cuts that must land on a word or a beat belong in the `video.tsx`.

## After the film: versions

```bash
ffmpeg-skill edit out.mp4 -o small.mp4 --max-mb 10
ffmpeg-skill edit out.mp4 -o loop.gif --from 2.2 --to 4.6 --width 480
ffmpeg-skill edit intro.mp4 out.mp4 -o joined.mp4 --crossfade 0.5
```

- **Do not turn a film you made on its side.** A 16:9 film in a 9:16 frame is a small strip between blurred bars, and a crop cuts its words off. The same goes for `--for reels`, `shorts`, `tiktok` or `linkedin`: each also crops to that place's frame (LinkedIn to a square). Change `width` and `height` in `config` and lay the film out again for the new shape. Use `--frame 9:16 --fit blur` only for a video whose source is gone.
- A size limit costs sharpness: 22 seconds of 1080x1920 squeezed under 1 MB came out at 354x630. The answer says what full size would need; pass that on to the user.
- Add captions, titles and logos in the `video.tsx`, not here, so they follow the film's own type and the design review can read them.
- When the answer warns ("this frame may cut them off at its sides"), do not deliver the file: look at it.
- Loudness is already set by `export.loudness` in `config`; use `--lufs` only for footage or for a video from elsewhere.

## Check

It reports its own checks. Look at the result as well: a still from the start, the middle and the end, and listen across every join, or ask the user to.
