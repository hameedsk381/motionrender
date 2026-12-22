// B-roll loop: Seamless B-roll loop with continuous ambient motion, floating hero plate, and rhythmic camera choreography.
// A scene block of 150 frames, made to come in with a fade. Put it in a <Sequence>; it is yours to edit.
// Props:
//   footage: Optional background video or picture asset
//   label: Top tag or kicker
//   headline: Main takeaway or narration line
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-broll-loop",
  name: "B-roll loop",
  category: "effect",
  kind: "scene",
  durationFrames: 150,
  description: "Seamless B-roll loop with continuous ambient motion, floating hero plate, and rhythmic camera choreography.",
  transition: { type: "fade", durationFrames: 12 },
  props: { footage: "", label: "LOOP ENGINEERING", headline: "Continuous visual momentum" },
  params: {
    footage: { type: "string", default: "", description: "Optional background video or picture asset" },
    label: { type: "string", default: "LOOP ENGINEERING", description: "Top tag or kicker" },
    headline: { type: "string", default: "Continuous visual momentum", description: "Main takeaway or narration line" },
  },
};
export type FxBrollLoopProps = { footage: string; label: string; headline: string };

export default function FxBrollLoop({ footage = "", label = "LOOP ENGINEERING", headline = "Continuous visual momentum" }: Partial<FxBrollLoopProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { bg, surface, text, muted, accent, fontDisplay } = useTheme();
  return <Layers transition={meta.transition} items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      {
        id: "ambient-glow",
        type: "circle",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.45),
        width: round(min(canvas.width, canvas.height) * 0.85),
        fill: accent,
        opacity: 0.16,
        blur: 100,
        animations: [
          {
            property: "scale",
            keyframes: [
              { frame: 0, value: 1, easing: "easeInOut" },
              { frame: 75, value: 1.15, easing: "easeInOut" },
              { frame: 150, value: 1 },
            ],
          },
        ],
      },
      {
        id: "hero-card",
        type: "rect",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.46),
        width: round(min(canvas.width, canvas.height) * 0.72),
        height: round(min(canvas.width, canvas.height) * 0.72),
        fill: surface,
        radius: 16,
        stroke: muted,
        strokeWidth: 2,
        shadow: { color: "rgba(0,0,0,0.22)", blur: 30, offsetX: 0, offsetY: 14 },
        animations: [
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 0.46), easing: "easeInOut" },
              { frame: 75, value: round(canvas.height * 0.46 - 16), easing: "easeInOut" },
              { frame: 150, value: round(canvas.height * 0.46) },
            ],
          },
          {
            property: "rotation",
            keyframes: [
              { frame: 0, value: -1.5, easing: "easeInOut" },
              { frame: 75, value: 1.5, easing: "easeInOut" },
              { frame: 150, value: -1.5 },
            ],
          },
        ],
      },
      ...(footage ? [{
        id: "footage-layer",
        type: "video",
        src: footage,
        objectFit: "cover",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.46),
        width: round(min(canvas.width, canvas.height) * 0.68),
        height: round(min(canvas.width, canvas.height) * 0.68),
        radius: 12,
        loop: true,
        animations: [
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 0.46), easing: "easeInOut" },
              { frame: 75, value: round(canvas.height * 0.46 - 16), easing: "easeInOut" },
              { frame: 150, value: round(canvas.height * 0.46) },
            ],
          },
          {
            property: "rotation",
            keyframes: [
              { frame: 0, value: -1.5, easing: "easeInOut" },
              { frame: 75, value: 1.5, easing: "easeInOut" },
              { frame: 150, value: -1.5 },
            ],
          },
        ],
      }] : []),
      ...(!footage ? [{
        id: "hero-badge",
        type: "circle",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.46),
        width: round(min(canvas.width, canvas.height) * 0.28),
        fill: accent,
        opacity: 0.9,
        shadow: { color: "rgba(0,0,0,0.18)", blur: 16, offsetX: 0, offsetY: 8 },
        animations: [
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 0.46), easing: "easeInOut" },
              { frame: 75, value: round(canvas.height * 0.46 - 16), easing: "easeInOut" },
              { frame: 150, value: round(canvas.height * 0.46) },
            ],
          },
          {
            property: "scale",
            keyframes: [
              { frame: 0, value: 1, easing: "easeInOut" },
              { frame: 75, value: 1.08, easing: "easeInOut" },
              { frame: 150, value: 1 },
            ],
          },
        ],
      }] : []),
      ...(!footage ? [{
        id: "hero-icon",
        type: "text",
        content: "⚡",
        fontSize: round(min(canvas.width, canvas.height) * 0.12),
        color: "#111111",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.46 - min(canvas.width, canvas.height) * 0.01),
        animations: [
          {
            property: "y",
            keyframes: [
              {
                frame: 0,
                value: round(canvas.height * 0.46 - min(canvas.width, canvas.height) * 0.01),
                easing: "easeInOut",
              },
              {
                frame: 75,
                value: round(canvas.height * 0.46 - min(canvas.width, canvas.height) * 0.01 - 16),
                easing: "easeInOut",
              },
              { frame: 150, value: round(canvas.height * 0.46 - min(canvas.width, canvas.height) * 0.01) },
            ],
          },
        ],
        fontFamily: fontDisplay,
      }] : []),
      {
        id: "kicker-tag",
        type: "text",
        content: label,
        fontFamily: "Inter",
        fontWeight: 800,
        fontSize: round(min(canvas.width, canvas.height) * 0.034),
        color: accent,
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.22),
        textAlign: "center",
      },
      {
        id: "headline-text",
        type: "text",
        content: headline,
        fontFamily: "Inter",
        fontWeight: 700,
        fontSize: round(min(canvas.width, canvas.height) * 0.046),
        color: text,
        maxWidth: round(min(canvas.width, canvas.height) * 0.78),
        textAlign: "center",
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.78),
      },
      { id: "sfx-pad", type: "audio", src: "sfx:ambient-pad", startFrame: 0, volume: 0.4 },
    ]} />;
}
