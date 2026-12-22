// Day to night: Your footage turning from warm daylight to a cool blue night over about two seconds, with a darkening vignette.
// A scene block of 150 frames, made to come in with a fade. Put it in a <Sequence>; it is yours to edit.
// Props:
//   footage: The video to put the effect on (asset id or relative path); the theme background shows without one
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-day-to-night",
  name: "Day to night",
  category: "effect",
  kind: "scene",
  durationFrames: 150,
  description: "Your footage turning from warm daylight to a cool blue night over about two seconds, with a darkening vignette.",
  transition: { type: "fade", durationFrames: 12 },
  props: { footage: "" },
  params: {
    footage: {
      type: "string",
      default: "",
      description: "The video to put the effect on (asset id or relative path); the theme background shows without one",
    },
  },
};
export type FxDayToNightProps = { footage: string };

export default function FxDayToNight({ footage = "" }: Partial<FxDayToNightProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round } = Math;   // what the block's expressions use
  const { bg } = useTheme();
  return <Layers transition={meta.transition} items={[
      { id: "bg", type: "rect", x: 0, y: 0, width: canvas.width, height: canvas.height, fill: bg },
      ...(footage ? [{
        id: "footage",
        type: "video",
        src: footage,
        objectFit: "cover",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
      }] : []),
      {
        id: "warm",
        type: "rect",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
        fill: "#ff9a3c",
        blendMode: "soft-light",
        animations: [
          {
            property: "opacity",
            keyframes: [{ frame: 0, value: 0.55 }, { frame: 60, value: 0.55 }, { frame: 90, value: 0, easing: "glide" }],
          },
        ],
      },
      {
        id: "cool",
        type: "rect",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
        fill: "#1d3fd8",
        blendMode: "multiply",
        opacity: 0,
        animations: [{ property: "opacity", keyframes: [{ frame: 30, value: 0 }, { frame: 90, value: 0.75, easing: "glide" }] }],
      },
      {
        id: "night",
        type: "rect",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
        fill: "#050a22",
        blendMode: "normal",
        opacity: 0,
        animations: [{ property: "opacity", keyframes: [{ frame: 30, value: 0 }, { frame: 90, value: 0.35, easing: "glide" }] }],
      },
      {
        id: "vignette",
        type: "rect",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
        fill: {
          type: "radial",
          center: [round(canvas.width * 0.5), round(canvas.height * 0.45)],
          radius: round(canvas.height * 0.7),
          stops: [{ offset: 0.5, color: "transparent" }, { offset: 1, color: "#000000b3" }],
        },
        opacity: 0,
        animations: [{ property: "opacity", keyframes: [{ frame: 30, value: 0 }, { frame: 90, value: 1 }] }],
      },
      { id: "sfx-1", type: "audio", src: "sfx:riser", startFrame: 20, volume: 0.25 },
    ]} />;
}
