---
name: ove-voiceover-captions
description: Add a voiceover and word-timed captions to an MotionRender video, or caption existing audio, with scenes cut to the speech. Use when the user wants narration, subtitles or captions, or a video timed to its audio.
---

# Voiceover and captions

Speaking a written script and captioning a recording need no AI key; writing the script from a brief does (`ove ai doctor` shows what is configured). The main `ove` skill has the caption layer fields and the "Timing from media" section.

## Narrate a video

- Generate and add the voiceover: `ove ai narrate --brief "what the video says" --composition video.tsx`.
- Use your own script: `ove ai narrate script.txt --composition video.tsx --voice <name>`.
- For Telugu and Hindi on this computer, use `--voice voca-te` or `voca-hi` first: a woman's conversational voice, chosen in a blind listening test over the plainer one below. It also takes a style: `-neutral`, `-happy`, `-sad`, `-anger`, `-fear`, `-surprise`, `-disgust` (`voca-te-happy`). Numbers, ₹, short forms such as OTP and common English words may stay as written.
- More voices that run on this computer, in 11 Indian languages: `--voice tiny-hi-female`, `tiny-te-male` … They read plainly, in the language's own letters, and their licence asks for the credit line the command prints.
- A video made by `ove ai compose --narration` gets one script over the whole video.
- The video gets a loudness target of -16 LUFS unless `export.loudness` is already set.

## Caption existing audio

`ove ai transcribe voice.wav --composition video.tsx --start 1.2` makes word timings and adds a captions layer. `--start` is the second the audio begins. TinyASR does it on this computer, with no key and no upload (about 40 MB downloaded once per language group). Pass `--language` when you know it, and read the words before rendering: names and similar-sounding words go wrong.

## Check the result

1. `mr review video.tsx --output review.png`: look for captions on screen under 0.7 s, text under the captions, and loudness outside -20 to -11 LUFS.
2. `mr still video.tsx --frame <n>` at a spoken word to confirm captions and the scene agree.
3. `mr captions video.tsx --output captions.srt` exports a subtitle file.

## Rules

- Captions are drawn on top, in their own scene, so they are not zoomed by a scene camera; keep them `fixed` if you place them yourself in a scene that has a camera.
- Cut scenes to the speech, not the other way round. Time beats to the words (`media[...]`) instead of typing frame numbers.
- Read the script back: facts in a brief are not verified by OVE.
