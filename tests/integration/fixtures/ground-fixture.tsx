import { Layers } from '@ove/react';

// What colour is behind a text: the video's light ground, or a shape drawn on it. "OK" is light on a red circle (fine); "Faint" is light on the light ground (too faint to read).
export const config = { id: 'ground', width: 640, height: 360, fps: 30, durationInFrames: 30 };

export default function Ground() {
  return (
    <Layers items={[
      { id: 'bg', type: 'rect', x: 0, y: 0, width: 640, height: 360, fill: '#f4f3f0' },
      { id: 'dot', type: 'circle', x: 160, y: 180, width: 160, fill: '#d40f0c' },
      { id: 'ok', type: 'text', content: 'OK', x: 160, y: 150, fontSize: 64, color: '#f4f3f0', textAlign: 'center' },
      { id: 'faint', type: 'text', content: 'Faint', x: 460, y: 150, fontSize: 64, color: '#eceae6', textAlign: 'center' },
    ]} />
  );
}
