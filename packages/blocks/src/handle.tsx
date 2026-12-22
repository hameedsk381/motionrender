// Handle: A social handle or website in the bottom right corner.
// An overlay block of 120 frames, drawn over whatever is playing. Put it in a <Sequence>; it is yours to edit.
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "handle",
  name: "Handle",
  category: "overlay",
  kind: "overlay",
  durationFrames: 120,
  description: "A social handle or website in the bottom right corner.",
  props: { handle: "@yourbrand" },
  params: { handle: { type: "string", default: "@yourbrand" } },
};
export type HandleProps = { handle: string };

export default function Handle({ handle = "@yourbrand" }: Partial<HandleProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { muted, fontBody } = useTheme();
  return <Layers items={[
      {
        id: "handle",
        type: "text",
        content: handle,
        x: round(canvas.width * 0.94),
        y: round(canvas.height * 0.93),
        fontSize: round(min(canvas.width, canvas.height) * 0.032),
        color: muted,
        textAlign: "right",
        fontWeight: 600,
        maxWidth: round(canvas.width * 0.5),
        animations: [{ property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1 }] }],
        fontFamily: fontBody,
      },
    ]} />;
}
