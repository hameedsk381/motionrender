// Feature list: A title and up to six bullet points that appear one after another.
// A scene block of 180 frames, made to come in with a push. Put it in a <Sequence>; it is yours to edit.
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "feature-list",
  name: "Feature list",
  category: "list",
  kind: "scene",
  durationFrames: 180,
  description: "A title and up to six bullet points that appear one after another.",
  transition: { type: "push", durationFrames: 16, direction: "left", easing: "glide" },
  props: {
    title: "What you get",
    items: [
      { text: "Frame-exact, repeatable renders" },
      { text: "Text that fits and reflows" },
      { text: "Sound, captions and music in one file" },
      { text: "Edit it all as plain JSON" },
    ],
  },
  params: {
    title: { type: "string", default: "What you get" },
    items: {
      type: "list",
      items: { text: { type: "string", default: "" } },
      default: [
        { text: "Frame-exact, repeatable renders" },
        { text: "Text that fits and reflows" },
        { text: "Sound, captions and music in one file" },
        { text: "Edit it all as plain JSON" },
      ],
    },
  },
};
export type FeatureListProps = { title: string; items: Record<string, any>[] };

export default function FeatureList({ title = "What you get", items = [{"text":"Frame-exact, repeatable renders"},{"text":"Text that fits and reflows"},{"text":"Sound, captions and music in one file"},{"text":"Edit it all as plain JSON"}] }: Partial<FeatureListProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { bg, text, accent, accent2, headWeight, fontDisplay, density } = useTheme();
  return <Layers camera={{
      animations: [{ property: "zoom", keyframes: [{ frame: 0, value: 1 }, { frame: 180, value: 1.04, easing: "drift" }] }],
    }} transition={meta.transition} items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      {
        id: "glow",
        type: "circle",
        x: round(canvas.width * 0.7),
        y: round(canvas.height * 0.6),
        width: round(min(canvas.width, canvas.height) * 1.1),
        fill: accent,
        opacity: 0.1,
        blur: 120,
        animations: [
          { property: "scale", keyframes: [{ frame: 0, value: 0.9 }, { frame: 150, value: 1.1, easing: "drift" }] },
          {
            property: "x",
            keyframes: [
              { frame: 0, value: round(canvas.width * 0.7) },
              { frame: 180, value: round(canvas.width * 0.6), easing: "drift" },
            ],
          },
        ],
      },
      {
        id: "glow2",
        type: "circle",
        x: round(canvas.width * 0.30000000000000004),
        y: round(canvas.height * 0.4),
        width: round(min(canvas.width, canvas.height) * 0.8),
        fill: accent2,
        opacity: 0.06,
        blur: 140,
        animations: [
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 0.4) },
              { frame: 180, value: round(canvas.height * 0.30000000000000004), easing: "drift" },
            ],
          },
          { property: "scale", keyframes: [{ frame: 0, value: 1.1 }, { frame: 150, value: 0.9, easing: "drift" }] },
        ],
      },
      {
        id: "stack",
        type: "group",
        x: round(canvas.width * 0.08),
        y: 0,
        width: round(canvas.width * 0.84),
        height: canvas.height,
        layout: {
          direction: "column",
          gap: round(min(canvas.width, canvas.height) * 0.03 * density),
          align: "start",
          justify: "center",
        },
        children: [
          {
            id: "title",
            type: "text",
            content: title,
            fontSize: round(min(canvas.width, canvas.height) * 0.075),
            color: text,
            fontWeight: headWeight,
            maxWidth: round(canvas.width * 0.84),
            maxLines: 2,
            minFontSize: round(min(canvas.width, canvas.height) * 0.05),
            startFrame: 0,
            animations: [
              { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
              { property: "y", keyframes: [{ frame: 0, value: 24, easing: "land" }, { frame: 18, value: 0 }] },
            ],
            fontFamily: fontDisplay,
          },
          {
            id: "items",
            type: "group",
            width: round(canvas.width * 0.84),
            layout: { direction: "column", gap: round(min(canvas.width, canvas.height) * 0.032 * density), align: "start" },
            children: [
              ...(items).flatMap((it, index, { length: count }) => [
                {
                  id: `item-${index}`,
                  type: "group",
                  startFrame: 16 + index * 12,
                  layout: { direction: "row", gap: round(min(canvas.width, canvas.height) * 0.026), align: "center" },
                  animations: [{ property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 12, value: 1 }] }],
                  children: [
                    { id: `dot-${index}`, type: "circle", width: round(min(canvas.width, canvas.height) * 0.026), fill: accent },
                    {
                      id: `line-${index}`,
                      type: "text",
                      content: it.text,
                      fontSize: round(min(canvas.width, canvas.height) * 0.05),
                      color: text,
                      maxWidth: round(canvas.width * 0.78),
                      maxLines: 2,
                      minFontSize: round(min(canvas.width, canvas.height) * 0.032),
                    },
                  ],
                },
              ]),
            ],
          },
        ],
      },
      ...(items).flatMap((x, index, { length: count }) => [{ id: `sfx-item-${index}`, type: "audio", src: "sfx:tick", startFrame: 16 + index * 12, volume: 0.35 }]),
    ]} />;
}
