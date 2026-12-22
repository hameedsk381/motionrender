// Word-synced captions: Captions that follow the speech word by word, the word being said in the accent colour and the rest in white, in a dark rounded box. Needs word timings: run ove ai transcribe on the audio and give the captions asset id.
// An overlay block of 300 frames, drawn over whatever is playing. Put it in a <Sequence>; it is yours to edit.
// Props:
//   src: A captions asset id or a .json/.srt/.vtt file with word timings
import { Layers, useTheme, useVideoConfig } from '@ove/react';

export const meta = {
  id: "fx-captions",
  name: "Word-synced captions",
  category: "effect",
  kind: "overlay",
  durationFrames: 300,
  description: "Captions that follow the speech word by word, the word being said in the accent colour and the rest in white, in a dark rounded box. Needs word timings: run ove ai transcribe on the audio and give the captions asset id.",
  props: { src: "" },
  params: {
    src: {
      type: "string",
      default: "",
      description: "A captions asset id or a .json/.srt/.vtt file with word timings",
    },
  },
};
export type FxCaptionsProps = { src: string };

export default function FxCaptions({ src = "" }: Partial<FxCaptionsProps>) {
  const { width: W, height: H } = useVideoConfig(), canvas = { width: W, height: H };
  const { round, min } = Math;   // what the block's expressions use
  const { accent2 } = useTheme();
  return <Layers items={[
      ...(src ? [{
        id: "cap",
        type: "captions",
        src: src,
        x: round(canvas.width * 0.5),
        y: round(canvas.height * 0.74),
        textAlign: "center",
        maxWidth: round(canvas.width * 0.84),
        fontSize: round(min(canvas.width, canvas.height) * 0.058),
        fontWeight: 800,
        color: "#ffffff",
        highlightColor: accent2,
        background: "rgba(5,8,20,0.6)",
        padding: round(min(canvas.width, canvas.height) * 0.018),
        radius: round(min(canvas.width, canvas.height) * 0.02),
      }] : []),
    ]} />;
}
