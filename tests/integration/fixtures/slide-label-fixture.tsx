import { AbsoluteFill, useCurrentFrame } from '@ove/react';
export const config = { id: 'slide-label', width: 640, height: 360, fps: 30, durationInFrames: 60, background: '#102030' };
export default function SlideLabel() {
  const frame = useCurrentFrame();
  return <AbsoluteFill style={{ color: '#ffffff', fontFamily: 'Inter' }}>
    <div style={{ position: 'absolute', left: 24, top: 16, fontSize: 14 }}>02 / 05</div>
    <div style={{ position: 'absolute', left: 60 + frame, top: 140, fontSize: 72 }}>Open 24/7</div>
    <div style={{ position: 'absolute', left: 40, top: 260, fontSize: 40, whiteSpace: 'nowrap' }}>come</div>
    <div style={{ position: 'absolute', left: 143, top: 260, fontSize: 40 }}>inside</div>
    <div style={{ position: 'absolute', left: 340, top: 260, fontSize: 40 }}>one trip</div>
  </AbsoluteFill>;
}
