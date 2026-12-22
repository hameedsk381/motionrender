// Badge: A small highlighted label in the top left corner, such as NEW or LIVE.
// An overlay block of 90 frames, drawn over whatever is playing. Put it in a <Sequence>; it is yours to edit.
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "badge",
  name: "Badge",
  category: "overlay",
  kind: "overlay",
  durationFrames: 90,
  description: "A small highlighted label in the top left corner, such as NEW or LIVE.",
  props: { label: "NEW" },
  params: { label: { type: "string", default: "NEW" } },
};
export type BadgeProps = { label: string };

export default function Badge({ label = "NEW" }: Partial<BadgeProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { bg, accent, fontBody } = useTheme();
  return <Layers items={[
      {
        id: "tag",
        type: "text",
        spans: [{ text: `  ${label}  `, background: accent, color: bg, fontWeight: 800 }],
        x: round(canvas.width * 0.06),
        y: round(canvas.height * 0.05),
        fontSize: round(min(canvas.width, canvas.height) * 0.032),
        letterSpacing: round(min(canvas.width, canvas.height) * 0.003),
        animations: [
          { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 10, value: 1 }] },
          { property: "scale", keyframes: [{ frame: 0, value: 0.8, easing: "pop" }, { frame: 14, value: 1 }] },
        ],
        fontFamily: fontBody,
      },
      { id: "sfx-in", type: "audio", src: "sfx:pop", startFrame: 0, volume: 0.3 },
    ]} />;
}
