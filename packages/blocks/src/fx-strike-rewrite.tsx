// Strike and rewrite: An old statement in white, struck through in red, with the corrected statement rising in beneath it in the accent colour.
// An overlay block of 120 frames, drawn over whatever is playing. Put it in a <Sequence>; it is yours to edit.
import { Layers, StrikeRewrite, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-strike-rewrite",
  name: "Strike and rewrite",
  category: "effect",
  kind: "overlay",
  durationFrames: 120,
  description: "An old statement in white, struck through in red, with the corrected statement rising in beneath it in the accent colour.",
  props: { old: "Edit every frame by hand", corrected: "Describe the video once" },
  params: {
    old: { type: "string", default: "Edit every frame by hand" },
    corrected: { type: "string", default: "Describe the video once" },
  },
};
export type FxStrikeRewriteProps = { old: string; corrected: string };

export default function FxStrikeRewrite({ old = "Edit every frame by hand", corrected = "Describe the video once" }: Partial<FxStrikeRewriteProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { accent2 } = useTheme();
  return <Layers items={[
      {
        id: "rewrite",
        type: "element",
        width: round(canvas.width * 0.88),
        height: round(min(canvas.width, canvas.height) * 0.3),
        x: round(canvas.width * 0.06),
        y: round(canvas.height * 0.5),
        element: <StrikeRewrite old={old} corrected={corrected} accent2={accent2} unit={round(min(canvas.width, canvas.height))} />,
      },
      { id: "sfx-1", type: "audio", src: "sfx:tick", startFrame: 24, volume: 0.35 },
      { id: "sfx-2", type: "audio", src: "sfx:ding", startFrame: 52, volume: 0.3 },
    ]} />;
}
