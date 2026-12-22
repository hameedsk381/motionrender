// Colour grade: Your footage with a colour look (warm, cool, cinematic, teal-orange, noir, vivid or faded) plus an optional vignette. The grade is the scene's grade property, so you can fine-tune exposure, contrast, saturation, temperature, tint, shadows, highlights and fade.
// A scene block of 120 frames, made to come in with a fade. Put it in a <Sequence>; it is yours to edit.
// Props:
//   footage: The video to put the effect on (asset id or relative path); the theme background shows without one
//   look: warm, cool, cinematic, teal-orange, noir, vivid or faded
//   vignette: 0 for none, 1 for strong
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-grade-look",
  name: "Colour grade",
  category: "effect",
  kind: "scene",
  durationFrames: 120,
  description: "Your footage with a colour look (warm, cool, cinematic, teal-orange, noir, vivid or faded) plus an optional vignette. The grade is the scene's grade property, so you can fine-tune exposure, contrast, saturation, temperature, tint, shadows, highlights and fade.",
  transition: { type: "fade", durationFrames: 12 },
  props: { footage: "", look: "cinematic", vignette: 0.55 },
  params: {
    footage: {
      type: "string",
      default: "",
      description: "The video to put the effect on (asset id or relative path); the theme background shows without one",
    },
    look: {
      type: "string",
      default: "cinematic",
      description: "warm, cool, cinematic, teal-orange, noir, vivid or faded",
    },
    vignette: { type: "number", default: 0.55, description: "0 for none, 1 for strong" },
  },
};
export type FxGradeLookProps = { footage: string; look: string; vignette: number };

export default function FxGradeLook({ footage = "", look = "cinematic", vignette = 0.55 }: Partial<FxGradeLookProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round } = Math;   // what the block's expressions use
  const { bg } = useTheme();
  return <Layers transition={meta.transition} items={[
      {
        id: "graded",
        type: "group",
        x: 0,
        y: 0,
        width: canvas.width,
        height: canvas.height,
        grade: { look: look },
        children: [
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
        ],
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
          radius: round(canvas.height * 0.75),
          stops: [{ offset: 0.55, color: "transparent" }, { offset: 1, color: "#000000" }],
        },
        opacity: vignette,
      },
    ]} />;
}
