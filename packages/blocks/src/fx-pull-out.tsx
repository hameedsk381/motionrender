// Pull-out reveal: Starts on a close crop (1.35 times) of your footage and pulls out to the full frame in about 1.2 seconds.
// A scene block of 120 frames, made to come in with a fade. Put it in a <Sequence>; it is yours to edit.
// Props:
//   footage: The video to put the effect on (asset id or relative path); the theme background shows without one
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-pull-out",
  name: "Pull-out reveal",
  category: "effect",
  kind: "scene",
  durationFrames: 120,
  description: "Starts on a close crop (1.35 times) of your footage and pulls out to the full frame in about 1.2 seconds.",
  transition: { type: "fade", durationFrames: 12 },
  props: { footage: "" },
  params: {
    footage: {
      type: "string",
      default: "",
      description: "The video to put the effect on (asset id or relative path); the theme background shows without one",
    },
  },
};
export type FxPullOutProps = { footage: string };

export default function FxPullOut({ footage = "" }: Partial<FxPullOutProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { bg } = useTheme();
  return <Layers camera={{
      animations: [{ property: "zoom", keyframes: [{ frame: 0, value: 1.35 }, { frame: 36, value: 1, easing: "land" }] }],
    }} transition={meta.transition} items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      ...(footage ? [{
        id: "footage",
        type: "video",
        src: footage,
        objectFit: "cover",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
      }] : []),
      { id: "sfx-1", type: "audio", src: "sfx:whoosh", startFrame: 0, volume: 0.35 },
    ]} />;
}
