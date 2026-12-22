// Highlighter sweep: A keyword in bold type with an accent highlight bar sweeping across behind it, left to right.
// An overlay block of 90 frames, drawn over whatever is playing. Put it in a <Sequence>; it is yours to edit.
import { Layers, Highlighter, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-highlighter",
  name: "Highlighter sweep",
  category: "effect",
  kind: "overlay",
  durationFrames: 90,
  description: "A keyword in bold type with an accent highlight bar sweeping across behind it, left to right.",
  props: { word: "ENDLESS" },
  params: { word: { type: "string", default: "ENDLESS" } },
};
export type FxHighlighterProps = { word: string };

export default function FxHighlighter({ word = "ENDLESS" }: Partial<FxHighlighterProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { accent } = useTheme();
  return <Layers items={[
      {
        id: "highlight",
        type: "element",
        width: round(canvas.width * 0.92),
        height: round(min(canvas.width, canvas.height) * 0.2),
        x: round(canvas.width * 0.04),
        y: round(canvas.height * 0.6),
        element: <Highlighter word={word} accent={accent} size={round(min(canvas.width, canvas.height) * 0.11)} />,
      },
      { id: "sfx-1", type: "audio", src: "sfx:whoosh", startFrame: 8, volume: 0.35 },
    ]} />;
}
