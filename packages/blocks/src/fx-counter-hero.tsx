// Counter hero: A very large number counting up from zero, with a label and a line of description.
// An overlay block of 120 frames, drawn over whatever is playing. Put it in a <Sequence>; it is yours to edit.
import { Layers, CountUp, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-counter-hero",
  name: "Counter hero",
  category: "effect",
  kind: "overlay",
  durationFrames: 120,
  description: "A very large number counting up from zero, with a label and a line of description.",
  props: { value: 36, suffix: "", label: "CREATIVE EFFECTS", detail: "One engine, endless compositions." },
  params: {
    value: { type: "number", default: 36 },
    suffix: { type: "string", default: "" },
    label: { type: "string", default: "CREATIVE EFFECTS" },
    detail: { type: "string", default: "One engine, endless compositions." },
  },
};
export type FxCounterHeroProps = { value: number; suffix: string; label: string; detail: string };

export default function FxCounterHero({ value = 36, suffix = "", label = "CREATIVE EFFECTS", detail = "One engine, endless compositions." }: Partial<FxCounterHeroProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { accent2, fontDisplay, fontBody } = useTheme();
  return <Layers items={[
      {
        id: "shade",
        type: "rect",
        x: 0,
        y: round(canvas.height * 0.5),
        width: canvas.width,
        height: round(canvas.height * 0.5),
        fill: {
          type: "linear",
          from: [0, round(canvas.height * 0.5)],
          to: [0, canvas.height],
          stops: [{ offset: 0, color: "transparent" }, { offset: 1, color: "#000000cc" }],
        },
        animations: [{ property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1 }] }],
      },
      {
        id: "count",
        type: "element",
        width: round(canvas.width * 0.92),
        height: round(min(canvas.width, canvas.height) * 0.28),
        startFrame: 6,
        x: round(canvas.width * 0.04),
        y: round(canvas.height * 0.58),
        element: <CountUp value={value} suffix={suffix} size={round(min(canvas.width, canvas.height) * 0.24)} weight={900} align={"center"} letterSpacing={"-0.03em"} duration={70} />,
      },
      {
        id: "label",
        type: "text",
        content: label,
        fontSize: round(min(canvas.width, canvas.height) * 0.05),
        color: accent2,
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.75),
        fontWeight: 800,
        letterSpacing: round(min(canvas.width, canvas.height) * 0.006),
        textAlign: "center",
        maxWidth: round(canvas.width * 0.88),
        maxLines: 1,
        minFontSize: round(min(canvas.width, canvas.height) * 0.03),
        startFrame: 24,
        animations: [
          { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 0.75) + 24, easing: "land" },
              { frame: 18, value: round(canvas.height * 0.75) },
            ],
          },
        ],
        fontFamily: fontDisplay,
      },
      {
        id: "detail",
        type: "text",
        content: detail,
        fontSize: round(min(canvas.width, canvas.height) * 0.032),
        color: "#ffffff",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.81),
        textAlign: "center",
        maxWidth: round(canvas.width * 0.8),
        maxLines: 2,
        minFontSize: round(min(canvas.width, canvas.height) * 0.022),
        startFrame: 34,
        animations: [
          { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 0.81) + 20, easing: "land" },
              { frame: 18, value: round(canvas.height * 0.81) },
            ],
          },
        ],
        fontFamily: fontBody,
      },
      { id: "sfx-1", type: "audio", src: "sfx:riser", startFrame: 4, volume: 0.3 },
      { id: "sfx-2", type: "audio", src: "sfx:ding", startFrame: 76, volume: 0.35 },
    ]} />;
}
