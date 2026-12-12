// What a React video contains besides its pictures: the sound and footage it plays, the words it speaks, and its named scenes. A video is a React file; this is
// the manifest found beside it (by discovery, see discover.ts), so the mixer, review, batch and workers need no JSON composition to know what is in it.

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
  /** Footage shown only where a matte (a video or picture: a cut-out, a shape, a gradient) says so. */ matte?: Matte;
  muted?: boolean;
  fit?: string;
  radius?: number;
  /** Where the footage sits, in pixels. */ box?: { x: number; y: number; width: number; height: number };
  /** Footage that moves or resizes: keyframes counted from the clip's first frame. */ motion?: { property: 'x' | 'y' | 'width' | 'height'; keyframes: { frame: number; value: number }[] }[];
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
