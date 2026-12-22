// Title hero: Opening title: small kicker, big headline that rises word by word, a short line under it.
// A scene block of 120 frames, made to come in with a push. Put it in a <Sequence>; it is yours to edit.
// Props:
//   variant: Layout: left (stacked left), center (centred stack) or band (accent panel on the left)
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "title-hero",
  name: "Title hero",
  category: "title",
  kind: "scene",
  durationFrames: 120,
  description: "Opening title: small kicker, big headline that rises word by word, a short line under it.",
  transition: { type: "push", durationFrames: 16, direction: "left", easing: "glide" },
  props: {
    kicker: "INTRODUCING",
    headline: "Make something people remember",
    subtitle: "One clear line about why it matters.",
    variant: "left",
  },
  params: {
    kicker: { type: "string", default: "INTRODUCING" },
    headline: { type: "string", default: "Make something people remember" },
    subtitle: { type: "string", default: "One clear line about why it matters." },
    variant: {
      type: "string",
      default: "left",
      description: "Layout: left (stacked left), center (centred stack) or band (accent panel on the left)",
    },
  },
};
export type TitleHeroProps = { kicker: string; headline: string; subtitle: string; variant: string };

export default function TitleHero({ kicker = "INTRODUCING", headline = "Make something people remember", subtitle = "One clear line about why it matters.", variant = "left" }: Partial<TitleHeroProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { bg, text, muted, accent, accent2, headWeight, fontDisplay, fontBody, motion, density } = useTheme();
  return <Layers camera={{
      animations: [{ property: "zoom", keyframes: [{ frame: 0, value: 1 }, { frame: 120, value: 1.08, easing: "drift" }] }],
    }} transition={meta.transition} items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      {
        id: "glow",
        type: "circle",
        x: round(canvas.width * 0.55),
        y: round(canvas.height * -0.1),
        width: round(min(canvas.width, canvas.height) * 1.1),
        fill: accent,
        opacity: 0.14,
        blur: 120,
        animations: [
          { property: "scale", keyframes: [{ frame: 0, value: 0.9 }, { frame: 150, value: 1.1, easing: "drift" }] },
          {
            property: "x",
            keyframes: [
              { frame: 0, value: round(canvas.width * 0.55) },
              { frame: 180, value: round(canvas.width * 0.45000000000000007), easing: "drift" },
            ],
          },
        ],
      },
      {
        id: "glow2",
        type: "circle",
        x: round(canvas.width * 0.44999999999999996),
        y: round(canvas.height * 1.1),
        width: round(min(canvas.width, canvas.height) * 0.8),
        fill: accent2,
        opacity: 0.084,
        blur: 140,
        animations: [
          {
            property: "y",
            keyframes: [
              { frame: 0, value: round(canvas.height * 1.1) },
              { frame: 180, value: round(canvas.height * 1), easing: "drift" },
            ],
          },
          { property: "scale", keyframes: [{ frame: 0, value: 1.1 }, { frame: 150, value: 0.9, easing: "drift" }] },
        ],
      },
      ...(variant == 'band' ? [{
        id: "band",
        type: "rect",
        x: 0,
        y: 0,
        width: round(canvas.width * 0.36),
        height: canvas.height,
        fill: accent,
        opacity: 1,
      }] : []),
      {
        id: "stack",
        type: "group",
        x: variant == 'band' ? round(canvas.width * 0.04) : variant == 'center' ? 0 : round(canvas.width * 0.08),
        y: 0,
        width: round(canvas.width * (variant == 'band' ? 0.3 : variant == 'center' ? 1 : 0.84)),
        height: canvas.height,
        layout: {
          direction: "column",
          gap: round(min(canvas.width, canvas.height) * 0.03 * density),
          align: variant == 'center' ? 'center' : 'start',
          justify: "center",
        },
        children: [
          {
            id: "kicker",
            type: "text",
            content: kicker,
            fontSize: round(min(canvas.width, canvas.height) * 0.032),
            color: variant == 'band' ? bg : accent,
            fontWeight: 700,
            letterSpacing: round(min(canvas.width, canvas.height) * 0.006),
            startFrame: 0,
            animations: [
              { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
              { property: "y", keyframes: [{ frame: 0, value: 20, easing: "land" }, { frame: 18, value: 0 }] },
            ],
            fontFamily: fontBody,
            textAlign: variant == 'center' ? 'center' : 'left',
          },
          {
            id: "headline",
            type: "text",
            content: headline,
            fontSize: round(min(canvas.width, canvas.height) * 0.1),
            color: variant == 'band' ? bg : text,
            fontWeight: headWeight,
            lineHeight: 1.14,
            maxWidth: round(canvas.width * (variant == 'band' ? 0.28 : 0.84)),
            maxLines: 4,
            minFontSize: round(min(canvas.width, canvas.height) * 0.06),
            split: { by: "words", stagger: 4, preset: motion, duration: 18 },
            startFrame: 8,
            fontFamily: fontDisplay,
            textAlign: variant == 'center' ? 'center' : 'left',
          },
          {
            id: "rule",
            type: "rect",
            width: round(min(canvas.width, canvas.height) * 0.12),
            height: round(min(canvas.width, canvas.height) * 0.008),
            radius: round(min(canvas.width, canvas.height) * 0.004),
            fill: variant == 'band' ? bg : accent,
            startFrame: 26,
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
            id: "subtitle",
            type: "text",
            content: subtitle,
            fontSize: round(min(canvas.width, canvas.height) * 0.04),
            color: variant == 'band' ? bg : muted,
            maxWidth: round(canvas.width * (variant == 'band' ? 0.28 : 0.7)),
            maxLines: 3,
            minFontSize: round(min(canvas.width, canvas.height) * 0.028),
            startFrame: 34,
            animations: [
              { property: "opacity", keyframes: [{ frame: 0, value: 0 }, { frame: 14, value: 1, easing: "glide" }] },
              { property: "y", keyframes: [{ frame: 0, value: 24, easing: "land" }, { frame: 18, value: 0 }] },
            ],
            fontFamily: fontBody,
            textAlign: variant == 'center' ? 'center' : 'left',
          },
        ],
      },
      { id: "sfx-in", type: "audio", src: "sfx:whoosh", startFrame: 3, volume: 0.45 },
    ]} />;
}
