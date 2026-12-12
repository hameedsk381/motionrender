import { Series } from '@ove/react';

// Five named scenes of exactly the same length: review reads their lengths from the video's named scenes, not from composition scenes (a video written as code has one).
export const config = { id: 'rhythm', width: 160, height: 90, fps: 30, durationInFrames: 150 };
const colours = ['#1e293b', '#334155', '#1e3a8a', '#14532d', '#4c1d95'];
export default function Rhythm() {
  return (
    <Series>
      {colours.map((background, i) => (
        <Series.Sequence key={i} durationInFrames={30} name={`Scene ${i + 1}`}>
          <div style={{ position: 'absolute', inset: 0, background }} />
        </Series.Sequence>
      ))}
    </Series>
  );
}
