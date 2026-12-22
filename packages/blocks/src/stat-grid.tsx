// Stat grid: Three numbers side by side, each with a label.
// A scene block of 120 frames, made to come in with a push. Put it in a <Sequence>; it is yours to edit.
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "stat-grid",
  name: "Stat grid",
  category: "data",
  kind: "scene",
  durationFrames: 120,
  description: "Three numbers side by side, each with a label.",
  transition: { type: "push", durationFrames: 16, direction: "left", easing: "glide" },
  props: {
    title: "The results",
    stats: [
      { value: "3x", label: "faster to make" },
      { value: "40%", label: "lower cost" },
      { value: "100%", label: "repeatable" },
    ],
  },
  params: {
    title: { type: "string", default: "The results" },
    stats: {
      type: "list",
      items: { value: { type: "string", default: "" }, label: { type: "string", default: "" } },
      default: [
        { value: "3x", label: "faster to make" },
        { value: "40%", label: "lower cost" },
        { value: "100%", label: "repeatable" },
      ],
    },
  },
};
export type StatGridProps = { title: string; stats: Record<string, any>[] };

export default function StatGrid({ title = "The results", stats = [{"value":"3x","label":"faster to make"},{"value":"40%","label":"lower cost"},{"value":"100%","label":"repeatable"}] }: Partial<StatGridProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min, max } = Math;   // what the block's expressions use
  const { bg, text, muted, accent, accent2, headWeight, fontDisplay, density } = useTheme();
  return <Layers camera={{
      animations: [{ property: "zoom", keyframes: [{ frame: 0, value: 1 }, { frame: 120, value: 1.05, easing: "drift" }] }],
    }} transition={meta.transition} items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      {
        id: "glow",
        type: "circle",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.8),
        width: round(min(canvas.width, canvas.height) * 1.1),
        fill: accent,
        opacity: 0.1,
        blur: 120,
        animations: [
          { property: "scale", keyframes: [{ frame: 0, value: 0.9 }, { frame: 150, value: 1.1, easing: "drift" }] },
          {
            property: "x",
            keyframes: [
              { frame: 0, value: round(canvas.width * 0.5) },
              { frame: 180, value: round(canvas.width * 0.4), easing: "drift" },
            ],
          },
        ],
      },
      {
        id: "glow2",
        type: "circle",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.19999999999999996),
        width: round(min(canvas.width, canvas.height) * 0.8),
        fill: accent2,
        opacity: 0.06,
        blur: 140,
        animations: [
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 0.19999999999999996) },
              { frame: 180, value: round(canvas.height * 0.09999999999999998), easing: "drift" },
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
          gap: round(min(canvas.width, canvas.height) * 0.07 * density),
          align: "start",
          justify: "center",
        },
        children: [
          {
            id: "title",
            type: "text",
            content: title,
            fontSize: round(min(canvas.width, canvas.height) * 0.05),
            color: text,
            fontWeight: headWeight,
            maxWidth: round(canvas.width * 0.84),
            maxLines: 2,
            minFontSize: round(min(canvas.width, canvas.height) * 0.036),
            startFrame: 0,
            animations: [
              { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
              { property: "y", keyframes: [{ frame: 0, value: 24, easing: "land" }, { frame: 18, value: 0 }] },
            ],
            fontFamily: fontDisplay,
          },
          {
            id: "cells",
            type: "group",
            width: round(canvas.width * 0.84),
            layout: {
              direction: "row",
              gap: round(min(canvas.width, canvas.height) * 0.04 * density),
              align: "start",
              justify: "space-between",
            },
            children: [
              ...(stats).flatMap((st, index, { length: count }) => [
                {
                  id: `cell-${index}`,
                  type: "group",
                  startFrame: 14 + index * 12,
                  layout: { direction: "column", gap: round(min(canvas.width, canvas.height) * 0.012) },
                  animations: [
                    { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 12, value: 1 }] },
                    { property: "y", keyframes: [{ frame: 0, value: 30, easing: "land" }, { frame: 18, value: 0 }] },
                  ],
                  children: [
                    {
                      id: `bar-${index}`,
                      type: "rect",
                      width: round(canvas.width * 0.84 / max(count, 1) - min(canvas.width, canvas.height) * 0.04),
                      height: round(min(canvas.width, canvas.height) * 0.008),
                      fill: accent,
                    },
                    {
                      id: `v-${index}`,
                      type: "text",
                      content: st.value,
                      fontSize: round(min(min(canvas.width, canvas.height) * 0.08, (canvas.width * 0.84 / max(count, 1) - min(canvas.width, canvas.height) * 0.04) * 0.3)),
                      color: accent,
                      fontWeight: 900,
                      maxWidth: round(canvas.width * 0.84 / max(count, 1) - min(canvas.width, canvas.height) * 0.04),
                      lineHeight: 1.05,
                    },
                    {
                      id: `l-${index}`,
                      type: "text",
                      content: st.label,
                      fontSize: round(min(canvas.width, canvas.height) * 0.032),
                      color: muted,
                      maxWidth: round(canvas.width * 0.84 / max(count, 1) - min(canvas.width, canvas.height) * 0.04),
                      maxLines: 3,
                      minFontSize: round(min(canvas.width, canvas.height) * 0.026),
                    },
                  ],
                },
              ]),
            ],
          },
        ],
      },
      ...(stats).flatMap((x, index, { length: count }) => [{ id: `sfx-cell-${index}`, type: "audio", src: "sfx:pop", startFrame: 14 + index * 12, volume: 0.4 }]),
    ]} />;
}
