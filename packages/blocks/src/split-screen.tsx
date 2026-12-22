// Split screen: A picture on one half and the message on the other (left and right on wide video, top and bottom on tall).
// A scene block of 150 frames, made to come in with a push. Put it in a <Sequence>; it is yours to edit.
// Props:
//   image: A picture (asset id or relative path); a colour panel appears without one
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "split-screen",
  name: "Split screen",
  category: "visual",
  kind: "scene",
  durationFrames: 150,
  description: "A picture on one half and the message on the other (left and right on wide video, top and bottom on tall).",
  transition: { type: "push", durationFrames: 16, direction: "left", easing: "glide" },
  props: {
    image: "",
    kicker: "FROM THE ROASTERY",
    headline: "Small batches, big flavour",
    body: "Every bag is roasted to order and shipped within two days.",
  },
  params: {
    image: {
      type: "string",
      default: "",
      description: "A picture (asset id or relative path); a colour panel appears without one",
    },
    kicker: { type: "string", default: "FROM THE ROASTERY" },
    headline: { type: "string", default: "Small batches, big flavour" },
    body: { type: "string", default: "Every bag is roasted to order and shipped within two days." },
  },
};
export type SplitScreenProps = { image: string; kicker: string; headline: string; body: string };

export default function SplitScreen({ image = "", kicker = "FROM THE ROASTERY", headline = "Small batches, big flavour", body = "Every bag is roasted to order and shipped within two days." }: Partial<SplitScreenProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { bg, text, muted, accent, accent2, headWeight, fontDisplay, fontBody, density } = useTheme();
  return <Layers camera={{
      animations: [{ property: "zoom", keyframes: [{ frame: 0, value: 1.02 }, { frame: 150, value: 1.07, easing: "drift" }] }],
    }} transition={meta.transition} items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      {
        id: "panel",
        type: "rect",
        x: 0,
        y: 0,
        width: canvas.width > canvas.height ? round(canvas.width * 0.5) : canvas.width,
        height: canvas.width > canvas.height ? canvas.height : round(canvas.height * 0.5),
        fill: accent,
        opacity: 0.9,
      },
      {
        id: "orb",
        type: "circle",
        x: canvas.width > canvas.height ? round(canvas.width * 0.25) : round(canvas.width * 0.5),
        y: canvas.width > canvas.height ? round(canvas.height * 0.5) : round(canvas.height * 0.25),
        width: round(min(canvas.width, canvas.height) * 0.5),
        fill: accent2,
        opacity: 0.6,
        blur: 60,
        animations: [{ property: "scale", keyframes: [{ frame: 0, value: 0.8 }, { frame: 150, value: 1.2, easing: "drift" }] }],
      },
      ...(image ? [{
        id: "photo",
        type: "image",
        src: image,
        objectFit: "cover",
        x: 0,
        y: 0,
        width: canvas.width > canvas.height ? round(canvas.width * 0.5) : canvas.width,
        height: canvas.width > canvas.height ? canvas.height : round(canvas.height * 0.5),
      }] : []),
      {
        id: "copy",
        type: "group",
        x: canvas.width > canvas.height ? round(canvas.width * 0.54) : round(canvas.width * 0.08),
        y: canvas.width > canvas.height ? 0 : round(canvas.height * 0.5),
        width: canvas.width > canvas.height ? round(canvas.width * 0.4) : round(canvas.width * 0.84),
        height: canvas.width > canvas.height ? canvas.height : round(canvas.height * 0.5),
        layout: {
          direction: "column",
          gap: round(min(canvas.width, canvas.height) * 0.025 * density),
          align: "start",
          justify: "center",
        },
        children: [
          {
            id: "kicker",
            type: "text",
            content: kicker,
            fontSize: round(min(canvas.width, canvas.height) * 0.03),
            color: accent,
            fontWeight: 700,
            letterSpacing: round(min(canvas.width, canvas.height) * 0.006),
            startFrame: 0,
            animations: [
              { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
              { property: "y", keyframes: [{ frame: 0, value: 20, easing: "land" }, { frame: 18, value: 0 }] },
            ],
            fontFamily: fontBody,
          },
          {
            id: "headline",
            type: "text",
            content: headline,
            fontSize: round(min(canvas.width, canvas.height) * 0.075),
            color: text,
            fontWeight: headWeight,
            lineHeight: 1.06,
            maxWidth: canvas.width > canvas.height ? round(canvas.width * 0.4) : round(canvas.width * 0.84),
            maxLines: 3,
            minFontSize: round(min(canvas.width, canvas.height) * 0.05),
            startFrame: 8,
            animations: [
              { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
              { property: "y", keyframes: [{ frame: 0, value: 28, easing: "land" }, { frame: 18, value: 0 }] },
            ],
            fontFamily: fontDisplay,
          },
          {
            id: "rule",
            type: "rect",
            width: round(min(canvas.width, canvas.height) * 0.12),
            height: round(min(canvas.width, canvas.height) * 0.008),
            radius: round(min(canvas.width, canvas.height) * 0.004),
            fill: accent,
            startFrame: 24,
            animations: [
              {
                property: "width",
                keyframes: [
                  { frame: 0, value: 1 },
                  { frame: 20, value: round(min(canvas.width, canvas.height) * 0.12), easing: "land" },
                ],
              },
            ],
          },
          {
            id: "body",
            type: "text",
            content: body,
            fontSize: round(min(canvas.width, canvas.height) * 0.04),
            color: muted,
            maxWidth: canvas.width > canvas.height ? round(canvas.width * 0.38) : round(canvas.width * 0.8),
            maxLines: 4,
            minFontSize: round(min(canvas.width, canvas.height) * 0.03),
            startFrame: 30,
            animations: [
              { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
              { property: "y", keyframes: [{ frame: 0, value: 20, easing: "land" }, { frame: 18, value: 0 }] },
            ],
            fontFamily: fontBody,
          },
        ],
      },
      { id: "sfx-in", type: "audio", src: "sfx:whoosh", startFrame: 3, volume: 0.4 },
    ]} />;
}
