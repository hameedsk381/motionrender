import { Audio, Captions, Loop, Series, Video } from '@ove/react';

// A React video whose sound and footage do not depend on the frame: discovery finds all of it from one render. Scenes are named, a clip sits in a Loop, and words are spoken.
export const config = { id: 'media-static', width: 320, height: 180, fps: 30, durationInFrames: 90, background: '#101820' };

const words = [{ text: 'Hello', start: 0, end: 0.5 }, { text: 'again', start: 0.5, end: 1 }];

export default function MediaStatic() {
  return (
    <Series>
      <Series.Sequence durationInFrames={40} name="Hook">
        <Video src="clip.mp4" width={160} height={90} left={20} top={20} radius={8} />
        <Audio src="sfx:whoosh" />
        <Captions words={words} />
      </Series.Sequence>
      <Series.Sequence durationInFrames={50} name="Loop">
        <Loop durationInFrames={25}><Audio src="sfx:pop" volume={0.7} /></Loop>
      </Series.Sequence>
    </Series>
  );
}
