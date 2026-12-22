// Progress bar: A thin bar along the bottom that fills over the length you give it.
// An overlay block of 300 frames, drawn over whatever is playing. Put it in a <Sequence>; it is yours to edit.
// Props:
//   frames: How many frames the bar takes to fill
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "progress-bar",
  name: "Progress bar",
  category: "overlay",
  kind: "overlay",
  durationFrames: 300,
  description: "A thin bar along the bottom that fills over the length you give it.",
  props: { frames: 300 },
  params: { frames: { type: "number", default: 300, description: "How many frames the bar takes to fill" } },
};
export type ProgressBarProps = { frames: number };

export default function ProgressBar({ frames = 300 }: Partial<ProgressBarProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round } = Math;   // what the block's expressions use
  const { surface, accent } = useTheme();
  return <Layers items={[
      {
        id: "track",
        type: "rect",
        x: 0,
        y: canvas.height - round(canvas.height * 0.008),
        width: canvas.width,
        height: round(canvas.height * 0.008),
        fill: surface,
      },
      {
        id: "fill",
        type: "rect",
        x: 0,
        y: canvas.height - round(canvas.height * 0.008),
        width: 1,
        height: round(canvas.height * 0.008),
        fill: accent,
        animations: [
          {
            property: "width",
            keyframes: [{ frame: 0, value: 1 }, { frame: frames, value: canvas.width, easing: "linear" }],
          },
        ],
      },
    ]} />;
}
