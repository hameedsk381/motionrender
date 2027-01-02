# Third-party licenses

Runtime dependencies are MIT (Zod), Apache-2.0 (Playwright), and the separately installed FFmpeg executable (license depends on the selected build). Run `pnpm licenses list` before distribution and retain FFmpeg build notices.

## Downloaded on first use, not included

- [TinyASR](https://github.com/dkaraush/tinyasr), Apache-2.0 (engine and models; the project moved from GPL-3.0 on 2026-12-29), and the [Silero VAD](https://github.com/snakers4/silero-vad) model it uses, MIT. `packages/ai/src/tinyasr.ts` fetches them from a pinned commit for speech to text. Its authors trained the models mainly on YODAS v3 (CC BY 3.0).

- [Indic Tiny TTS](https://huggingface.co/sulabhkatiyar), CC BY 4.0, by Sulabh Katiyar, trained on [Rasa](https://huggingface.co/datasets/ai4bharat/Rasa) by AI4Bharat (CC BY 4.0), with the Vocos vocoder (MIT). `packages/ai/src/tiny-tts.ts` fetches the voices from pinned versions and runs them with [ONNX Runtime Web](https://github.com/microsoft/onnxruntime) (MIT), also fetched. A video that uses these voices should carry the credit `mr voice` prints.

- [Tiny Voca Indic 30M](https://huggingface.co/RL10x/tiny-voca-indic-30m) by RL10x, trained on [Rasa](https://huggingface.co/datasets/ai4bharat/Rasa) by AI4Bharat: weights CC BY 4.0. `packages/ai/src/tiny-voca.ts` fetches them from a pinned version. A video that uses the voice should carry the credit `mr voice` prints.

## Included code

- `packages/ai/src/tiny-voca-graphs.ts` holds the network structure of Tiny Voca Indic 30M, exported from its code, and the Hindi rules in `packages/ai/src/voca-text.ts` are converted from it: Apache-2.0, RL10x, built on [tiny-voca](https://github.com/n4ze3m/tiny-voca), Copyright Muhammed Nazeem. The Telugu rules are our own. eSpeak NG (GPL), which the original uses, is not used or included.

- `packages/ai/src/indic-numbers.ts` is converted from the text rules of Indic Tiny TTS; its number words come from AI4Bharat's [indic-numtowords](https://github.com/AI4Bharat/indic-numtowords), MIT, Copyright (c) 2022 AI4Bharat.

## Included media

- `packages/ffmpeg/sounds/` holds 44 recorded sounds by [Kenney](https://opengameart.org/content/50-rpg-sound-effects) and [rubberduck](https://opengameart.org/content/100-cc0-sfx), all CC0 1.0. `SOURCES.md` there names the pack and original file of each.
- `showcase/three-whistles/assets/voice-hi.wav` and `voice-te.wav` were spoken by Sreekar, a built-in voice of [Maya 2 Native](https://huggingface.co/maya-research/maya2-native) by Maya Research (model Apache-2.0). MotionRender does not include or call that model.
- `showcase/late-tea/assets/music.flac` and `score.wav` were played on instruments from the [Versilian Community Sample Library](https://github.com/sgossner/VCSL), CC0 1.0, with [music-skill](https://github.com/owoevan-dev/music-skill) (MIT), a separate program that is not included.

## Included skill content

- `packages/cli/skills/motion-design/` is [LottieFiles/motion-design-skill](https://github.com/LottieFiles/motion-design-skill), MIT, Copyright (c) 2025 LottieFiles. The files are included as published, with a short MotionRender note added at the top of `SKILL.md` and its front matter shortened to name and description; the licence text is in `packages/cli/skills/motion-design/LICENSE`.
