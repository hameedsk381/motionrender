// One trip: a drawn character who talks, blinks and makes his point, in 4 seconds. Four drawings and one voice line.
//   mr character drawings --name theo --gap talk:774,640 …   cuts the drawings out and finds the face (theo.json, assets/theo/)
//   mr voice "All my groceries come inside in one trip." --voice en-US-GuyNeural --output assets/voice.wav --fps 24
// The drawings are Theo from claude-2D-animation by sanskarprajapati (MIT: drawings/LICENSE).
import { AbsoluteFill, Audio, blinkAt, Character, characterAssets, mouthAt, Sequence, settle, useCurrentFrame } from 'motionrender/react';
import theo from './theo.json';
import words from './assets/voice.wav.words.json';

const FPS = 24;
export const config = { id: 'talking-character', name: 'One trip', width: 1920, height: 1080, fps: FPS, durationInFrames: 92, background: '#1c6470', export: { loudness: -16 }, assets: characterAssets(theo) };

const VOICE = 4, CREAM = '#fff6e4', GOLD = '#ffd23f';
const said = (word: string) => VOICE + Math.round(words.find(w => w.text.toLowerCase().startsWith(word))!.start * FPS);
const HIT = said('one');                                                   // the finger is up on "one"; the wind-up starts six frames before
const poseAt = (f: number) => (f < HIT - 6 ? 'talk' : f < HIT - 3 ? 'dip' : f < HIT ? 'halfway' : 'up');
// Each word appears whole, on the frame it is said.
const first = [{ text: 'All', x: 0, y: 0 }, { text: 'my', x: 192, y: 0 }, { text: 'groceries', x: 0, y: 128 }, { text: 'come', x: 0, y: 256 }, { text: 'inside', x: 372, y: 256 }];

export default function OneTrip() {
  const f = useCurrentFrame(), swing = settle((f - HIT) / FPS), type = { fontFamily: 'Archivo, sans-serif', fontWeight: 900, letterSpacing: -4 };
  return <AbsoluteFill>
    <Sequence from={VOICE}><Audio src="assets/voice.wav" /></Sequence>
    <Sequence from={HIT - 6} durationInFrames={20}><Audio src="sfx:whoosh" volume={0.25} /></Sequence>
    <Sequence from={HIT} durationInFrames={20}><Audio src="sfx:pop" volume={0.4} /></Sequence>
    <svg width={1920} height={1080} viewBox="0 0 1920 1080" style={{ position: 'absolute', left: 0, top: 0 }}>
      {f < HIT ? <g transform="translate(1090 410)">{first.filter(word => f >= said(word.text.toLowerCase())).map(word => <text key={word.text} {...type} x={word.x} y={word.y} fontSize={120} fill={CREAM}>{word.text}</text>)}</g>
        : <g transform={`translate(${1090 - swing * 14} 0)`}>
          <text {...type} x={0} y={250} fontSize={90} fill={CREAM}>in</text>
          <text {...type} x={-14} y={630} fontSize={340} letterSpacing={-14} fill={GOLD}>one</text>
          {f >= said('trip') && <text {...type} x={4} y={880} fontSize={150} fill={CREAM}>trip.</text>}
        </g>}
    </svg>
    <Character sheet={theo} pose={poseAt(f)} mouth={mouthAt(words, (f - VOICE) / FPS)} blink={blinkAt(f / FPS, [0.9, 2.9])} mouthTilt={-6}
      style={{ position: 'absolute', left: 90, top: 0, transformOrigin: '640px 1080px', transform: `rotate(${-swing * 1.1}deg) scale(${1 - swing * 0.008}, ${1 + swing * 0.022})` }} />
  </AbsoluteFill>;
}
