// The slow push or drift over a still picture that makes it feel filmed: a picture that fills the frame and creeps in (or out) while it is on screen. Pure in the frame, so it
// renders the same every time. A faceless short is mostly this: one generated picture per spoken line, each moving a little, cut to the narration.
import { createElement as h, type CSSProperties, type ReactElement } from 'react';
import { useCurrentFrame } from './index';

export type KenBurnsProps = {
  /** The picture: an asset id declared in config.assets, or a file path. */ src: string;
  /** How many frames the move takes (use the length of the line it is cut to); default 150. */ frames?: number;
  /** Scale at the start and at the end (default 1.04 to 1.18: a slow push in; swap them to pull out). */ from?: number; to?: number;
  /** Where the picture's centre sits at the start and the end, as a percent of the frame to shift by (default none). Keep it within what the extra scale covers. */ fromX?: number; toX?: number; fromY?: number; toY?: number;
  /** Ease in and out (default true) or move at a steady rate. */ ease?: boolean;
  objectFit?: 'cover' | 'contain';
  alt?: string;
  style?: CSSProperties;
};

/** A picture filling its box with a slow zoom and pan. Put it in an absolutely positioned or full-frame container, or give it `style`. */
export function KenBurns({ src, frames = 150, from = 1.04, to = 1.18, fromX = 0, toX = 0, fromY = 0, toY = 0, ease = true, objectFit = 'cover', alt = '', style }: KenBurnsProps): ReactElement {
  const frame = useCurrentFrame(), raw = Math.min(1, Math.max(0, frame / Math.max(1, frames))), p = ease ? raw * raw * (3 - 2 * raw) : raw;
  const scale = from + (to - from) * p, x = fromX + (toX - fromX) * p, y = fromY + (toY - fromY) * p;
  return h('div', { style: { position: 'absolute', inset: 0, overflow: 'hidden', ...style } },
    h('img', { src, alt, style: { width: '100%', height: '100%', objectFit, transform: `translate(${x}%, ${y}%) scale(${scale})`, transformOrigin: '50% 50%' } }));
}
