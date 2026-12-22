// Colour pop: The footage drains to black and white while the speaker stays in full colour. Needs a matte of the speaker.
// A scene block of 120 frames, made to come in with a fade. Put it in a <Sequence>; it is yours to edit.
// Props:
//   footage: Your video (asset id or relative path)
//   matte: A matte video or picture of the speaker: white where the speaker is. Make it with rembg, Robust Video Matting or an editor.
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-color-pop",
  name: "Colour pop",
  category: "effect",
  kind: "scene",
  durationFrames: 120,
  description: "The footage drains to black and white while the speaker stays in full colour. Needs a matte of the speaker.",
  transition: { type: "fade", durationFrames: 12 },
  props: { footage: "", matte: "" },
  params: {
    footage: { type: "string", default: "", description: "Your video (asset id or relative path)" },
    matte: {
      type: "string",
      default: "",
      description: "A matte video or picture of the speaker: white where the speaker is. Make it with rembg, Robust Video Matting or an editor.",
    },
  },
};
export type FxColorPopProps = { footage: string; matte: string };

export default function FxColorPop({ footage = "", matte = "" }: Partial<FxColorPopProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { bg } = useTheme();
  return <Layers transition={meta.transition} items={[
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
        filter: "grayscale(1) contrast(1.05)",
        animations: [{ property: "opacity", keyframes: [{ frame: 0, value: 1 }] }],
      }] : []),
      ...(footage && !matte ? [{
        id: "plain",
        type: "video",
        src: footage,
        objectFit: "cover",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
        opacity: 0,
      }] : []),
      ...(footage && matte ? [{
        id: "subject",
        type: "video",
        src: footage,
        objectFit: "cover",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
        matte: { src: matte, mode: "luma" },
      }] : []),
      { id: "sfx-1", type: "audio", src: "sfx:pop", startFrame: 6, volume: 0.35 },
    ]} />;
}
