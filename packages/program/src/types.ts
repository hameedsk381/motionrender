// What a React video contains besides its pictures: the sound and footage it plays, the words it speaks, and its named scenes. A video is a React file; this is
// the manifest found beside it (by discovery, see discover.ts), so the mixer, review, batch and workers need no JSON composition to know what is in it.

/** A layer the engine draws itself instead of the page: a 3D model, a shader, a Lottie animation, a p5 sketch, a physics world, a canvas code layer. `type` says which; the rest are that layer's own fields (as in the composition schema), apart from its box, which is the clip's. */
export type EngineLayerSpec = { type: 'model' | 'shader' | 'lottie' | 'p5' | 'physics' | 'code'; [field: string]: unknown };

/** A matte for a clip: white keeps the footage (luma), or the matte's own opacity does (alpha); `invert` keeps what it hides. */
export type Matte = { src: string; mode?: 'luma' | 'alpha'; invert?: boolean; type?: 'video' | 'image'; trimStart?: number; playbackRate?: number };

/** A sound or a piece of footage and the frames it is on screen: [from, to) counted in video frames. */
export type MediaClip = {
  kind: 'audio' | 'video';
  src: string;
  from: number;
  to: number;
  /** Frames of the source to skip. */ trim: number;
  rate: number;
  loop: boolean;
  volume: number;
  /** The component's `name`, when it gave one. */ name?: string;
  /** Audio only: the video frame where the enclosing Sequence or Loop pass starts (the clock the clip counts from). */ start?: number;
  /** Video only. */
  layer?: 'back' | 'front';
  /** Not footage: a layer the engine draws (see EngineLayerSpec). `src` is its file, when it has one. */ engine?: EngineLayerSpec;
  /** Footage shown only where a matte (a video or picture: a cut-out, a shape, a gradient) says so. */ matte?: Matte;
  muted?: boolean;
  fit?: string;
  radius?: number;
  /** Where the footage sits, in pixels. */ box?: { x: number; y: number; width: number; height: number };
  /** What changes while it is on screen: a clip's place and size, and for an engine layer the values it is drawn with (`--yaw`, a shader's `--speed`). Keyframes counted from the clip's first frame. */ motion?: { property: string; keyframes: { frame: number; value: number }[] }[];
};

/** Spoken words shown by a <Captions> component. Word times are seconds counted from `clockStart`. */
export type CaptionTrack = {
  id: string;
  /** The frames the captions can be on screen: [from, to). */ from: number;
  to: number;
  /** The video frame where the words' clock starts (the start of their Sequence). */ clockStart: number;
  /** Longest line, in words. */ maxWords: number;
  words: { text: string; start: number; end: number }[];
};

/** A named scene (a <Sequence name> or <Series.Sequence name>) and the frames it holds: [from, to). */
export type Marker = { kind: 'scene'; label: string; from: number; to: number };

export type ProgramManifest = { media: MediaClip[]; captions: CaptionTrack[]; markers: Marker[] };

/** How the manifest was found: one discovery render, checked against ordinary renders; or by rendering every frame; or not at all. */
export type ManifestMode = 'discovery' | 'scan' | 'none';
