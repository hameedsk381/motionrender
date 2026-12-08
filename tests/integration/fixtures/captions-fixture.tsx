import { AbsoluteFill, Captions, Series } from '@ove/react';

export const config = { id: 'demo', width: 640, height: 360, fps: 30, durationInFrames: 150, background: '#10151f' };

const words = [
  { text: 'Short', start: 0, end: 0.4 }, { text: 'links', start: 0.4, end: 0.8 }, { text: 'are', start: 0.8, end: 1.0 }, { text: 'IDs.', start: 1.0, end: 1.6 },
  { text: 'Encode', start: 2.0, end: 2.5 }, { text: 'them', start: 2.5, end: 2.8 }, { text: 'in', start: 2.8, end: 2.9 }, { text: 'base62.', start: 2.9, end: 3.6 },
];

export default function Demo() {
  return (
    <Series>
      <Series.Sequence durationInFrames={60} name="Hook">
        <AbsoluteFill style={{ background: '#1b2a41', alignItems: 'center', justifyContent: 'center' }}><div style={{ color: '#f4efe6', fontSize: 64, fontWeight: 700 }}>Hook</div></AbsoluteFill>
        <Captions words={words} color="#f4efe6" size={40} style={{ position: 'absolute', bottom: 40, left: 0, right: 0 }} />
      </Series.Sequence>
      <Series.Sequence durationInFrames={90} name="Body">
        <AbsoluteFill style={{ background: '#2a1b41', alignItems: 'center', justifyContent: 'center' }}><div style={{ color: '#f4efe6', fontSize: 64, fontWeight: 700 }}>Body</div></AbsoluteFill>
      </Series.Sequence>
    </Series>
  );
}
