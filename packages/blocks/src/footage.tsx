// Footage: Your video filling the frame (cover fit), the base the fx-* effects sit on. Give it the clip with --set src=clip.mp4 and its length with --frames.
// A scene block of 300 frames. Put it in a <Sequence>; it is yours to edit.
// Props:
//   src: A video (asset id or relative path); the theme background shows without one
//   trim: Frames of the clip to skip
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "footage",
  name: "Footage",
  category: "base",
  kind: "scene",
  durationFrames: 300,
  description: "Your video filling the frame (cover fit), the base the fx-* effects sit on. Give it the clip with --set src=clip.mp4 and its length with --frames.",
  props: { src: "", trim: 0 },
  params: {
    src: {
      type: "string",
      default: "",
      description: "A video (asset id or relative path); the theme background shows without one",
    },
    trim: { type: "number", default: 0, description: "Frames of the clip to skip" },
  },
};
export type FootageProps = { src: string; trim: number };

export default function Footage({ src = "", trim = 0 }: Partial<FootageProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { bg } = useTheme();
  return <Layers items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      ...(src ? [{
        id: "clip",
        type: "video",
        src: src,
        objectFit: "cover",
        trimStart: trim,
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
      }] : []),
    ]} />;
}
