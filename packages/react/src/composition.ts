// A JSON composition drawn as a React component. `compositionAsReact` (in the CLI) writes a video whose component is
// <CompositionView composition={…} /> with the composition as data, so every video, whatever made it, is a React video: one `react` layer
// the renderer mounts, with the same encoder, audio and review as any other. The code in the bundle is this file, not anything a model wrote.
//
// Coverage is deliberate and checked: `unsupportedFeatures` names what this view cannot draw yet (video, lottie, shader, code, captions,
// masks, grades, mattes, group layout, kinetic text), so a caller keeps the JSON route for a composition that uses them instead of
// shipping a video that silently lost them. Conventions follow the canvas runtime: a layer's x, y is its top-left corner (a circle's
// centre), rotation and scale pivot on (x + originX, y + originY), and text is aligned about x.
import { createElement, type CSSProperties, type ReactElement, type ReactNode } from 'react';
import { evaluateAnimation, ease, sceneOpacity, type Easing } from '@ove/animation';
import { cameraState, splitUnits } from '@ove/timeline';
import { EngineLayer, Sequence, useCurrentFrame, useVideoConfig } from './index';

type Layer = Record<string, any>;
type Scene = Record<string, any>;
/** A colour, or a gradient the renderer paints underneath every layer. */
type Background = string | { type: 'linear' | 'radial'; from?: [number, number]; to?: [number, number]; center?: [number, number]; radius?: number; stops: { offset: number; color: string }[] };
export type CompositionData = { width: number; height: number; fps: number; durationFrames: number; background?: Background; scenes: Scene[]; [key: string]: unknown };

const engineTypes = new Set(['model', 'shader', 'lottie', 'p5', 'physics', 'code']);
/** A layer the engine draws itself (a model, a shader, a Lottie, a p5 sketch, a physics world, a canvas function): it joins the video as an <EngineLayer>, not as markup. */
export const isEngineLayer = (layer: Layer): boolean => engineTypes.has(layer?.type);
const supportedTypes = new Set(['rect', 'circle', 'path', 'text', 'image', 'group', 'audio', 'react', 'captions', ...engineTypes]);
/** The frame rate of the composition being drawn: a captions layer reads time in seconds, a layer has only frames. Set by CompositionView at the start of every render. */
let drawingFps = 30;
/** The frame rate a captions layer reads its seconds at; `Layers` and CompositionView set it before drawing. */
export const setDrawingFps = (fps: number): void => { drawingFps = fps; };
const supportedTransitions = new Set(['fade', 'slide', 'zoom', 'wipe', 'push', 'dip', 'blur', 'whip']);

/** What in a composition this view cannot draw yet, in words. Empty means the composition converts without losing anything. */
export function unsupportedFeatures(composition: CompositionData): string[] {
  const found = new Set<string>();
  const walk = (layers: Layer[], where: string, inGroup = false) => {
    for (const layer of layers ?? []) {
      if (inGroup && isEngineLayer(layer)) found.add(`${layer.type} layers inside a group`);
      if (!supportedTypes.has(layer.type)) found.add(`${layer.type} layers (${where})`);
      if (layer.matte || layer.masked) found.add('mattes and masks');
      if (layer.clipPath) found.add('group clipping by a path');
      if (layer.type === 'text' && layer.spans?.length && layer.split) found.add('split rich text');
      if (layer.type === 'path' && layer.animations?.some((a: any) => a.property === 'd')) found.add('path morphing');
      if (layer.type === 'react') found.add('nested react layers');
      if (layer.type === 'captions' && !Array.isArray(layer.cues)) found.add('captions read from a file');
      // Gradients fill and outline shapes; on text they would need the glyphs as a clip, which this view does not do yet.
      if (layer.type === 'text' && (typeof layer.color === 'object' && layer.color || typeof layer.stroke === 'object' && layer.stroke || layer.spans?.some((span: any) => typeof span.color === 'object' && span.color))) found.add('gradient text');
      if (layer.animations?.some((a: any) => String(a.property).startsWith('--'))) found.add('shader variables');
      if (layer.children) walk(layer.children, where, true);
    }
  };
  composition.scenes.forEach(scene => {
    walk(scene.layers, `scene "${scene.id}"`);
    if (scene.camera && (scene.layers ?? []).some(isEngineLayer)) found.add('a scene camera over engine layers');
    for (const t of [scene.transitionIn, scene.transitionOut]) if (t && !supportedTransitions.has(t.type)) found.add(`${t.type} transitions`);
  });
  if ((composition as any).export?.transparent) found.add('transparent output');
  return [...found];
}

const num = (value: unknown, fallback: number) => (typeof value === 'number' && Number.isFinite(value) ? value : fallback);
/** A layer property at a frame (counted from the layer's own start): its animation when it has one, else its fixed value. */
const valueOf = (layer: Layer, property: string, frame: number): any => {
  const animation = (layer.animations ?? []).find((a: any) => a.property === property);
  return animation ? evaluateAnimation(animation, frame) : layer[property];
};
const fontStack = (family: unknown) => String(family ?? 'Inter').split(',').map(name => { const t = name.trim(); return /^[\w-]+$/.test(t) ? t : `"${t.replace(/"/g, '')}"`; }).join(', ') + ', sans-serif';
const originOf = (layer: Layer, axis: 'originX' | 'originY', extent: number) => (layer[axis] === 'center' ? extent / 2 : num(layer[axis], 0));



/**
 * The lines the canvas runtime would break this text into, using its own layoutText (a global in the render page) with the page's
 * font measuring, so wrapping, shrinking and ellipsis agree with the JSON route. Without a page (the Node scan), undefined: CSS wraps.
 */
function layoutLines(layer: Layer, size: number): { lines: string[]; fontSize: number; shift: number; measure: (text: string) => number } | undefined {
  const lay = (globalThis as any).layoutText as undefined | ((text: string, options: Record<string, unknown>, measure: (text: string, fontSize: number) => number) => { lines: string[]; fontSize: number });
  if (typeof lay !== 'function' || typeof document === 'undefined') return undefined;
  const ctx = (layoutLines as any).ctx ??= document.createElement('canvas').getContext('2d');
  if (!ctx) return undefined;
  const prefix = `${layer.fontStyle ?? 'normal'} ${layer.fontWeight ?? 400}`, stack = fontStack(layer.fontFamily);
  ctx.letterSpacing = `${num(layer.letterSpacing, 0)}px`;
  const laid = lay(String(layer.content ?? ''), { fontSize: size, maxWidth: layer.maxWidth, maxLines: layer.maxLines, minFontSize: layer.minFontSize }, (text: string, px: number) => { ctx.font = `${prefix} ${px}px ${stack}`; return ctx.measureText(text).width; });
  // The canvas draws a line with its baseline a font-dependent distance below the y it is given ('top'); CSS puts the baseline half the
  // leading plus the font's ascent below the top of the line box. The difference, measured for this very font, moves each line to where the canvas had it.
  ctx.font = `${prefix} ${laid.fontSize}px ${stack}`;
  // Ascent and descent are measured from the alphabetic baseline; the canvas's own offset from 'top' to that baseline is read in 'top' mode.
  ctx.textBaseline = 'alphabetic'; const metrics = ctx.measureText('Hg'); ctx.textBaseline = 'top'; const fromTop = ctx.measureText('Hg'); ctx.textBaseline = 'alphabetic';
  const lineBox = laid.fontSize * num(layer.lineHeight, 1.2), ascent = num(metrics.fontBoundingBoxAscent, 0), descent = num(metrics.fontBoundingBoxDescent, 0);
  const canvasBaseline = -num(fromTop.alphabeticBaseline, 0), cssBaseline = (lineBox - (ascent + descent)) / 2 + ascent;
  return { lines: laid.lines, fontSize: laid.fontSize, shift: metrics.fontBoundingBoxAscent === undefined ? 0 : canvasBaseline - cssBaseline, measure: (text: string) => { ctx.font = `${prefix} ${laid.fontSize}px ${stack}`; return ctx.measureText(text).width; } };
}

/** The order pieces of split text start in: step 0 starts first. Kept in step with unitSteps in the canvas runtime. */
function unitSteps(n: number, order: string | undefined, seed: string): number[] {
  const mid = (n - 1) / 2;
  if (order === 'reverse') return Array.from({ length: n }, (_, i) => n - 1 - i);
  if (order === 'center') return Array.from({ length: n }, (_, i) => Math.floor(Math.abs(i - mid)));
  if (order === 'edges') return Array.from({ length: n }, (_, i) => Math.floor(mid - Math.abs(i - mid)));
  if (order === 'random') { let s = 0; for (const ch of seed) s = (Math.imul(s, 31) + ch.charCodeAt(0)) | 0; const steps = Array.from({ length: n }, (_, i) => i); for (let i = n - 1; i > 0; i--) { s = (Math.imul(s, 1103515245) + 12345) | 0; const j = (s >>> 8) % (i + 1); [steps[i], steps[j]] = [steps[j]!, steps[i]!]; } return steps; }
  return Array.from({ length: n }, (_, i) => i);
}

/**
 * Rich text (spans), placed the way the canvas runtime places it: each line's baseline sits one font ascent below the line's top, words
 * are laid left to right from the aligned start, and a span's highlight and underline are drawn behind and under its words. Split rich
 * text is not drawn here yet. Without a page (the Node scan) it is undefined and the caller shows the plain text.
 */
function richContent(layer: Layer, size: number, highlight = 1): ReactNode[] | undefined {
  const lay = (globalThis as any).layoutRich as undefined | ((spans: any[], options: Record<string, unknown>, measure: (text: string, span: any, px: number) => number) => { lines: { runs: { text: string; span: number; kind: string; size: number; width: number }[]; width: number }[]; scale: number });
  if (typeof lay !== 'function' || typeof document === 'undefined') return undefined;
  const ctx = (layoutLines as any).ctx ??= document.createElement('canvas').getContext('2d');
  if (!ctx) return undefined;
  const spans: any[] = layer.spans, align = layer.textAlign ?? 'left';
  const stack = (span: any) => fontStack(span.fontFamily ?? layer.fontFamily);
  const weight = (span: any) => span.fontWeight ?? layer.fontWeight ?? 400, style = (span: any) => span.fontStyle ?? layer.fontStyle ?? 'normal';
  const font = (span: any, px: number) => `${style(span)} ${weight(span)} ${px}px ${stack(span)}`;
  ctx.letterSpacing = `${num(layer.letterSpacing, 0)}px`; ctx.textAlign = 'left'; ctx.textBaseline = 'alphabetic';
  const laid = lay(spans, { fontSize: size, maxWidth: layer.maxWidth, maxLines: layer.maxLines, minFontSize: layer.minFontSize }, (text, span, px) => { ctx.font = font(span, px); return ctx.measureText(text).width; });
  const out: ReactNode[] = []; let top = 0, k = 0;
  // Highlighter swipe, as in the canvas runtime: `highlight` reveals the span backgrounds left to right, one span after the next.
  const hl = Math.min(1, Math.max(0, highlight)), bgSpans = spans.map((x, i) => (x.background ? i : -1)).filter(i => i >= 0), spanTotal = spans.map(() => 0), spanSeen = spans.map(() => 0);
  for (const line of laid.lines) for (const run of line.runs) spanTotal[run.span]! += run.width;
  const lineHeight = num(layer.lineHeight, 1.2), ink = (span: any) => span.color ?? layer.color ?? '#ffffff';
  const stroke = layer.stroke && num(layer.strokeWidth, 0) > 0 && typeof layer.stroke === 'string' ? `${layer.strokeWidth}px ${layer.stroke}` : undefined;
  for (const line of laid.lines) {
    const lineSize = line.runs.length ? Math.max(...line.runs.map(run => run.size)) : size * laid.scale;
    const metrics = line.runs.map(run => { ctx.font = font(spans[run.span], run.size); const m = ctx.measureText('Hg'); return { ascent: num(m.fontBoundingBoxAscent, run.size * 0.8), descent: num(m.fontBoundingBoxDescent, run.size * 0.2) }; });
    const ascent = metrics.reduce((a, m) => Math.max(a, m.ascent), 0), base = top + (ascent || lineSize * 0.8);
    let x = align === 'center' ? -line.width / 2 : align === 'right' ? -line.width : 0;
    line.runs.forEach((run, i) => {
      const span = spans[run.span], m = metrics[i]!, left = x;
      let cover = run.width + run.size * 0.16;
      if (span.background && hl < 1) {
        const index = bgSpans.indexOf(run.span), p = Math.min(1, Math.max(0, hl * bgSpans.length - index)), shown = Math.min(run.width, Math.max(0, p * spanTotal[run.span]! - spanSeen[run.span]!));
        cover = shown > 0 ? shown + run.size * (shown >= run.width ? 0.16 : 0.08) : 0;
      }
      spanSeen[run.span]! += run.width;
      if (span.background && cover > 0) out.push(createElement('div', { key: k++, style: { position: 'absolute', left: left - run.size * 0.08, top: base - run.size * 0.95, width: cover, height: run.size * 1.25, borderRadius: run.size * 0.15, background: span.background } }));
      if (run.kind === 'word') {
        const textStyle: CSSProperties = { position: 'absolute', left, top: base - m.ascent, whiteSpace: 'pre', fontFamily: stack(span), fontSize: run.size, fontWeight: weight(span), fontStyle: style(span), letterSpacing: `${num(layer.letterSpacing, 0)}px`, lineHeight: `${m.ascent + m.descent}px`, color: ink(span) };
        if (stroke) (textStyle as any).WebkitTextStroke = stroke;
        out.push(createElement('div', { key: k++, style: textStyle }, run.text));
      }
      if (span.underline) out.push(createElement('div', { key: k++, style: { position: 'absolute', left, top: base + run.size * 0.12, width: run.width, height: Math.max(1, run.size * 0.07), background: ink(span) } }));
      x += run.width;
    });
    top += lineSize * lineHeight;
  }
  return out;
}

// Group layout: children placed one after another, measured as drawn. Mirrors boxOf and layoutPlan in the canvas runtime; a child's own x and y
// then offset it from its place, so entrance animations still work. Only children that are showing take part.
type Box = { w: number; h: number; ax: number; ay: number };
function textBoxOf(layer: Layer, local: number): Box {
  const size = num(valueOf(layer, 'fontSize', local), 48), lh = num(layer.lineHeight, 1.2), align = layer.textAlign ?? 'left';
  let w = 0, h = 0;
  const ctx = (layoutLines as any).ctx ??= typeof document === 'undefined' ? undefined : document.createElement('canvas').getContext('2d');
  if (layer.spans?.length) {
    const lay = (globalThis as any).layoutRich;
    if (typeof lay === 'function' && ctx) {
      ctx.letterSpacing = `${num(layer.letterSpacing, 0)}px`;
      const font = (span: any, px: number) => `${span.fontStyle ?? layer.fontStyle ?? 'normal'} ${span.fontWeight ?? layer.fontWeight ?? 400} ${px}px ${fontStack(span.fontFamily ?? layer.fontFamily)}`;
      const laid = lay(layer.spans, { fontSize: size, maxWidth: layer.maxWidth, maxLines: layer.maxLines, minFontSize: layer.minFontSize }, (text: string, span: any, px: number) => { ctx.font = font(span, px); return ctx.measureText(text).width; });
      w = Math.max(0, ...laid.lines.map((line: any) => line.width));
      h = laid.lines.reduce((n: number, line: any) => n + (line.runs.length ? Math.max(...line.runs.map((run: any) => run.size)) : size * laid.scale) * lh, 0);
    }
  } else {
    const lines = layoutLines(layer, size);
    if (lines) { w = Math.max(0, ...lines.lines.map(line => lines.measure(line))); h = lines.lines.length ? (lines.lines.length - 1) * lines.fontSize * lh + lines.fontSize : 0; }
  }
  return { w, h, ax: align === 'center' ? w / 2 : align === 'right' ? w : 0, ay: 0 };
}
const showing = (layer: Layer, own: number) => layer.visible !== false && own >= num(layer.startFrame, 0) && (layer.endFrame === undefined || own < layer.endFrame);
function boxOf(layer: Layer, own: number): Box {
  const local = own - num(layer.startFrame, 0), w = valueOf(layer, 'width', local), h = valueOf(layer, 'height', local);
  if (layer.type === 'text') return textBoxOf(layer, local);
  if (layer.type === 'circle') { const d = num(w, 40); return { w: d, h: d, ax: d / 2, ay: d / 2 }; }
  if (layer.type === 'group' && layer.layout) { const plan = layoutPlan(layer, own); return { w: num(w, plan.w), h: num(h, plan.h), ax: 0, ay: 0 }; }
  return { w: w || 0, h: h || 0, ax: 0, ay: 0 };
}
function layoutPlan(layer: Layer, own: number): { kids: Layer[]; places: { x: number; y: number }[]; w: number; h: number } {
  const local = own - num(layer.startFrame, 0), L = layer.layout, kids = (layer.children ?? []).filter((child: Layer) => showing(child, local)).sort((a: Layer, b: Layer) => num(a.zIndex, 0) - num(b.zIndex, 0));
  const boxes = kids.map((child: Layer) => boxOf(child, local)), row = L.direction === 'row', main = (b: Box) => (row ? b.w : b.h), cross = (b: Box) => (row ? b.h : b.w), pad = num(L.padding, 0), gap = num(L.gap, 0);
  const content = boxes.reduce((n: number, b: Box) => n + main(b), 0) + gap * Math.max(0, kids.length - 1), crossMax = Math.max(0, ...boxes.map(cross));
  const W = valueOf(layer, 'width', local), H = valueOf(layer, 'height', local);
  const innerMain = (row ? W : H) !== undefined ? (row ? W : H) - 2 * pad : content, innerCross = (row ? H : W) !== undefined ? (row ? H : W) - 2 * pad : crossMax;
  let pos = pad, step = gap;
  if (L.justify === 'center') pos = pad + (innerMain - content) / 2; else if (L.justify === 'end') pos = pad + innerMain - content; else if (L.justify === 'space-between' && kids.length > 1) step = gap + (innerMain - content) / (kids.length - 1);
  const places = boxes.map((b: Box) => { const c = L.align === 'center' ? pad + (innerCross - cross(b)) / 2 : L.align === 'end' ? pad + innerCross - cross(b) : pad, place = { x: (row ? pos : c) + b.ax, y: (row ? c : pos) + b.ay }; pos += main(b) + step; return place; });
  return { kids, places, w: row ? content + 2 * pad : crossMax + 2 * pad, h: row ? crossMax + 2 * pad : content + 2 * pad };
}

function layerBox(layer: Layer, frame: number) {
  const width = num(valueOf(layer, 'width', frame), 0), height = num(valueOf(layer, 'height', frame), 0);
  return { width, height };
}

function wrapperStyle(layer: Layer, frame: number, width: number, height: number): CSSProperties {
  const x = num(valueOf(layer, 'x', frame), 0), y = num(valueOf(layer, 'y', frame), 0);
  const scale = num(valueOf(layer, 'scale', frame), 1), rotation = num(valueOf(layer, 'rotation', frame), 0), opacity = num(valueOf(layer, 'opacity', frame), 1);
  // A circle is centred on x, y: its box starts half a diameter up and to the left, and "centre" origins mean that box's middle.
  const ox = layer.type === 'circle' ? 0 : originOf(layer, 'originX', width), oy = layer.type === 'circle' ? 0 : originOf(layer, 'originY', height);
  const sx = scale * num(valueOf(layer, 'scaleX', frame), 1);
  const sy = scale * num(valueOf(layer, 'scaleY', frame), 1);
  const style: CSSProperties = { position: 'absolute', left: 0, top: 0, opacity, transformOrigin: '0 0', transform: `translate(${x + ox}px, ${y + oy}px) rotate(${rotation}deg) scale(${sx}, ${sy}) translate(${-ox}px, ${-oy}px)` };
  const filters: string[] = [];
  const blur = num(valueOf(layer, 'blur', frame), 0);
  if (blur > 0) filters.push(`blur(${blur}px)`);
  if (layer.shadow) filters.push(`drop-shadow(${layer.shadow.offsetX ?? 0}px ${layer.shadow.offsetY ?? 0}px ${(layer.shadow.blur ?? 0) / 2}px ${layer.shadow.color})`);
  if (layer.filter) filters.push(String(layer.filter));
  if (filters.length) style.filter = filters.join(' ');
  if (layer.blendMode && layer.blendMode !== 'normal') style.mixBlendMode = layer.blendMode;
  return style;
}

/**
 * A colour or a gradient as an SVG paint. Gradient points are in the layer's own pixels, so they become user-space coordinates; a circle's
 * box starts half a diameter up and left of its centre, so its points move by `offset`. The id comes from the gradient's content, so two
 * layers with the same gradient share one definition and different ones never collide.
 */
function svgPaint(value: any, offset = 0): { paint: string | undefined; defs: ReactElement[] } {
  if (!value || typeof value !== 'object') return { paint: value, defs: [] };
  const key = JSON.stringify([value, offset]); let hash = 0; for (const ch of key) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  const id = `ove-grad-${(hash >>> 0).toString(36)}`;
  const stops = value.stops.map((stop: any, i: number) => createElement('stop', { key: i, offset: stop.offset, stopColor: stop.color }));
  const gradient = value.type === 'radial'
    ? createElement('radialGradient', { key: id, id, gradientUnits: 'userSpaceOnUse', cx: value.center[0] + offset, cy: value.center[1] + offset, r: value.radius }, stops)
    : createElement('linearGradient', { key: id, id, gradientUnits: 'userSpaceOnUse', x1: value.from[0] + offset, y1: value.from[1] + offset, x2: value.to[0] + offset, y2: value.to[1] + offset }, stops);
  return { paint: `url(#${id})`, defs: [gradient] };
}

/** Path trimming: the part of the outline between trimStart and trimEnd (shares of its length, animatable), drawn as one dash of a path measured as length 1. */
function trimProps(layer: Layer, frame: number): Record<string, unknown> {
  const start = Math.min(1, Math.max(0, num(valueOf(layer, 'trimStart', frame), 0))), end = Math.min(1, Math.max(start, num(valueOf(layer, 'trimEnd', frame), 1)));
  if (start <= 0 && end >= 1) return {};
  return { pathLength: 1, strokeDasharray: `${end - start} 2`, strokeDashoffset: -start };
}

function strokeProps(layer: Layer, frame: number, offset = 0): { props: Record<string, unknown>; defs: ReactElement[] } {
  const stroke = valueOf(layer, 'stroke', frame), width = num(valueOf(layer, 'strokeWidth', frame), 1);
  if (!stroke || !(width > 0)) return { props: {}, defs: [] };
  const { paint, defs } = svgPaint(stroke, offset);
  return { props: { stroke: paint, strokeWidth: width, strokeLinecap: layer.lineCap ?? 'butt', strokeLinejoin: layer.lineJoin ?? 'miter', strokeDasharray: layer.strokeDash?.join(' ') }, defs };
}

const gradeLooks: Record<string, Record<string, number>> = { warm: { temperature: .35, saturation: .08, contrast: .06 }, cool: { temperature: -.35, tint: .04, contrast: .05 }, cinematic: { contrast: .22, saturation: -.1, temperature: -.1, shadows: .08, highlights: -.08, fade: .1 }, 'teal-orange': { contrast: .2, saturation: .12, temperature: .18, tint: -.05, shadows: .05 }, noir: { saturation: -1, contrast: .35, shadows: -.1 }, vivid: { saturation: .45, contrast: .15 }, faded: { fade: .3, saturation: -.2, contrast: -.1 } };
/** Colour grading as an SVG filter (the same curve the canvas runtime draws): a tone table per channel, then saturation. The id comes from the numbers, so equal grades share one filter. */
export function gradeFilter(grade: Record<string, any>): { css: string; def: ReactElement } {
  const m: Record<string, number> = { ...(gradeLooks[grade.look] ?? {}) };
  for (const k of ['exposure', 'contrast', 'saturation', 'temperature', 'tint', 'shadows', 'highlights', 'fade']) if (typeof grade[k] === 'number') m[k] = (m[k] ?? 0) + grade[k];
  const key = JSON.stringify(m); let hash = 0; for (const ch of key) hash = (Math.imul(hash, 31) + ch.charCodeAt(0)) | 0;
  const id = `ove-grade-${(hash >>> 0).toString(36)}`;
  const e = m.exposure ?? 0, ct = m.contrast ?? 0, sat = m.saturation ?? 0, temp = m.temperature ?? 0, tint = m.tint ?? 0, sh = m.shadows ?? 0, hi = m.highlights ?? 0, fade = m.fade ?? 0;
  const gain = [1 + .18 * temp - .04 * tint, 1 - .1 * tint, 1 - .18 * temp - .04 * tint];
  const curve = (x: number, c: number) => { let v = x * Math.pow(2, e); v = (v - .5) * (1 + ct) + .5; v += sh * Math.pow(1 - x, 2) * .25 * (1 - x) + hi * x * x * .2; v *= c; v = fade * .12 + v * (1 - fade * .12); return Math.min(1, Math.max(0, v)); };
  const table = (c: number) => Array.from({ length: 17 }, (_, i) => curve(i / 16, gain[c]!).toFixed(4)).join(' ');
  const def = createElement('svg', { key: id, width: 0, height: 0, style: { position: 'absolute' } }, createElement('filter', { id, colorInterpolationFilters: 'sRGB' },
    createElement('feComponentTransfer', null, createElement('feFuncR', { type: 'table', tableValues: table(0) }), createElement('feFuncG', { type: 'table', tableValues: table(1) }), createElement('feFuncB', { type: 'table', tableValues: table(2) })),
    createElement('feColorMatrix', { type: 'saturate', values: String(Math.max(0, 1 + sat)) })));
  return { css: `url(#${id})`, def };
}

/**
 * An engine layer as an <EngineLayer> inside a Sequence that holds the frames it is on: `offset` is the video frame its scene starts at (0 inside a block, which is already in its own Sequence),
 * `sceneFrames` how long the scene lasts, `front` whether it draws over the markup (it was drawn after every markup layer) or under it.
 */
export function engineLayerElement(layer: Layer, key: string | number, offset: number, sceneFrames: number, front: boolean): ReactElement | null {
  if (layer.visible === false) return null;
  const { type, id, x, y, startFrame, endFrame, zIndex: _z, visible: _v, ...fields } = layer;
  const from = offset + num(startFrame, 0), to = offset + (endFrame === undefined ? sceneFrames : endFrame);
  return createElement(Sequence, { key, from, durationInFrames: Math.max(1, to - from), layout: 'none' }, createElement(EngineLayer, { type, left: x, top: y, layer: front ? 'front' : 'back', name: id, ...fields } as any));
}

/** One layer, drawn at a frame counted from the start of its scene (or block). */
export function drawLayer(layer: Layer, frame: number, key: string | number, assets: Map<string, string>): ReactElement | null {
  if (layer.visible === false || layer.type === 'audio') return null;
  const start = num(layer.startFrame, 0);
  if (frame < start || (layer.endFrame !== undefined && frame >= layer.endFrame)) return null;
  const local = frame - start;
  const { width, height } = layerBox(layer, local);
  let content: ReactNode;
  let w = width, h = height;
  if (layer.type === 'rect') {
    const fill = svgPaint(valueOf(layer, 'fill', local) ?? '#000000'), radius = Math.min(num(valueOf(layer, 'radius', local), 0), Math.min(width, height) / 2);
    const stroke = strokeProps(layer, local);
    content = createElement('svg', { width, height, style: { overflow: 'visible', display: 'block' } }, createElement('defs', null, ...fill.defs, ...stroke.defs), createElement('rect', { x: 0, y: 0, width, height, rx: radius, ry: radius, fill: fill.paint, ...stroke.props }));
  } else if (layer.type === 'circle') {
    const diameter = width || 40; const fill = svgPaint(valueOf(layer, 'fill', local) ?? '#000000', diameter / 2), stroke = strokeProps(layer, local, diameter / 2);
    w = h = diameter;
    content = createElement('svg', { width: diameter, height: diameter, style: { overflow: 'visible', display: 'block', transform: `translate(${-diameter / 2}px, ${-diameter / 2}px)` } }, createElement('defs', null, ...fill.defs, ...stroke.defs), createElement('circle', { cx: diameter / 2, cy: diameter / 2, r: diameter / 2, fill: fill.paint, ...stroke.props }));
  } else if (layer.type === 'path') {
    const fill = svgPaint(valueOf(layer, 'fill', local) ?? 'none'), stroke = strokeProps(layer, local);
    content = createElement('svg', { width: 1, height: 1, style: { overflow: 'visible', display: 'block' } }, createElement('defs', null, ...fill.defs, ...stroke.defs), createElement('path', { d: layer.d, fill: fill.paint, fillRule: layer.fillRule ?? 'nonzero', ...stroke.props, ...trimProps(layer, local) }));
  } else if (layer.type === 'captions') {
    // Inline cues, as the explainer writes them: the line being said (or just said, for up to 0.3 s), each word coloured by whether it is still to come, being said or said.
    const cues = (layer.cues ?? []) as { start: number; end: number; text: string; words?: { text: string; start: number; end: number }[] }[];
    const t = local / drawingFps - num(layer.offset, 0);
    let cue = cues.find(c => t >= c.start && t < c.end), finished = false;
    if (!cue) { cue = [...cues].reverse().find(c => c.end <= t && t - c.end < 0.3); finished = !!cue; }
    if (!cue) return null;
    const words = cue.words?.length && layer.mode !== 'lines' ? cue.words : cue.text.split(/\s+/).filter(Boolean).map(text => ({ text, start: 0, end: 0 }));
    const current = cue.words?.length && layer.mode !== 'lines' ? (finished ? words.length : words.reduce((at, word, i) => (word.start <= t ? i : at), -1)) : words.length;
    const boxWidth = num(layer.maxWidth, 900), size = num(layer.fontSize, 54), panel = typeof layer.background === 'string' && layer.background !== 'transparent', pad = panel ? num(layer.padding, 18) : 0;
    content = createElement('div', { style: { position: 'absolute', left: 0, top: 0, width: boxWidth, transform: `translateX(${-boxWidth / 2}px)`, boxSizing: 'border-box', textAlign: layer.textAlign ?? 'center', fontFamily: fontStack(layer.fontFamily), fontSize: size, fontWeight: layer.fontWeight ?? 700, lineHeight: 1.2, ...(panel ? { background: layer.background, padding: pad, borderRadius: num(layer.radius, 14) } : {}) } },
      words.map((word, i) => createElement('span', { key: i, style: { color: i < current ? layer.color ?? '#ffffff' : i === current ? layer.highlightColor ?? layer.color ?? '#ffffff' : layer.upcomingColor ?? layer.color ?? '#ffffff' } }, (i ? ' ' : '') + word.text)));
    w = boxWidth; h = size * 1.2 + pad * 2;
  } else if (layer.type === 'text') {
    const size = num(valueOf(layer, 'fontSize', local), 48), align = layer.textAlign ?? 'left';
    const textWidth = layer.maxWidth ? num(layer.maxWidth, 0) : undefined;
    // Aligned about x: centre and right text sit in a box that is centred or right-anchored on the layer's own x.
    const shift = align === 'center' ? '-50%' : align === 'right' ? '-100%' : '0';
    const style: CSSProperties = { position: 'absolute', left: 0, top: 0, whiteSpace: textWidth ? 'normal' : 'pre', width: textWidth, textAlign: align, transform: textWidth ? `translateX(${align === 'center' ? -textWidth / 2 : align === 'right' ? -textWidth : 0}px)` : `translateX(${shift})`, color: valueOf(layer, 'color', local) ?? '#ffffff', fontFamily: fontStack(layer.fontFamily), fontSize: size, fontWeight: layer.fontWeight ?? 400, fontStyle: layer.fontStyle ?? 'normal', letterSpacing: `${num(valueOf(layer, 'letterSpacing', local), 0)}px`, lineHeight: num(layer.lineHeight, 1.2), overflowWrap: 'normal' };
    if (layer.stroke && num(layer.strokeWidth, 0) > 0) (style as any).WebkitTextStroke = `${layer.strokeWidth}px ${layer.stroke}`;
    const rich = layer.spans?.length ? richContent(layer, size, num(valueOf(layer, 'highlight', local), 1)) : undefined, lines = layer.spans?.length ? undefined : layoutLines(layer, size);
    if (lines) {
      const lh = lines.fontSize * num(layer.lineHeight, 1.2);
      content = lines.lines.map((line: string, i: number) => createElement('div', { key: i, style: { ...style, width: undefined, whiteSpace: 'pre', fontSize: lines.fontSize, top: i * lh + lines.shift, transform: `translateX(${shift})`, lineHeight: `${lh}px` } }, line));
      if (layer.split) {
        // Split text: each word, letter or line is placed where the canvas would put it and animated on its own step.
        const by = layer.split.by ?? 'words', pieces: { text: string; x: number; y: number; w: number }[] = [];
        lines.lines.forEach((line: string, i: number) => {
          const width = lines.measure(line), start = align === 'center' ? -width / 2 : align === 'right' ? -width : 0, y = i * lh;
          if (by === 'lines') { pieces.push({ text: line, x: start, y, w: width }); return; }
          const re = by === 'letters' ? /\S/gu : /\S+/g; let m: RegExpExecArray | null;
          while ((m = re.exec(line))) pieces.push({ text: m[0], x: start + lines.measure(line.slice(0, m.index)), y, w: lines.measure(m[0]) });
        });
        const steps = unitSteps(pieces.length, layer.split.order, String(layer.id)), values = splitUnits(layer, local) as Record<string, any>[];
        content = pieces.map((p, i) => {
          const v = values[Math.min(steps[i]!, values.length - 1)] ?? {}, opacity = v.opacity ?? 1;
          if (opacity <= 0) return null;
          const pieceStyle: CSSProperties = { ...style, width: undefined, whiteSpace: 'pre', fontSize: lines.fontSize, lineHeight: `${lh}px`, left: p.x, top: p.y + lines.shift, opacity, color: v.color ?? style.color,
            transformOrigin: `${p.w / 2}px ${lines.fontSize / 2 - lines.shift}px`, transform: `translate(${v.x ?? 0}px, ${v.y ?? 0}px) rotate(${v.rotation ?? 0}deg) scale(${v.scale ?? 1})` };
          if (v.blur > 0) pieceStyle.filter = `blur(${v.blur}px)`;
          return createElement('div', { key: i, style: pieceStyle }, p.text);
        });
      }
    } else content = rich ?? createElement('div', { style }, layer.spans?.length ? layer.spans.map((span: any) => span.text).join('') : String(layer.content ?? ''));
  } else if (layer.type === 'element') {
    // A React element placed like any layer (position, size, animations, opacity): `Layers` puts it in a Sequence so the element's frame counts from the layer's start.
    w = width; h = height;
    content = layer.element as ReactNode;
  } else if (layer.type === 'image') {
    w = width; h = height;
    const src = assets.get(layer.src) ?? layer.src;
    content = createElement('img', { src, style: { width: width || undefined, height: height || undefined, objectFit: layer.objectFit ?? 'cover', borderRadius: num(layer.radius, 0), display: 'block' } });
  } else if (layer.type === 'group') {
    if (layer.layout) {
      const plan = layoutPlan(layer, local);
      content = plan.kids.map((child: Layer, i: number) => createElement('div', { key: i, style: { position: 'absolute', left: 0, top: 0, transform: `translate(${plan.places[i]!.x}px, ${plan.places[i]!.y}px)` } }, drawLayer(child, local, i, assets)));
    } else content = (layer.children ?? []).slice().sort((a: Layer, b: Layer) => num(a.zIndex, 0) - num(b.zIndex, 0)).map((child: Layer, i: number) => drawLayer(child, local, i, assets));
    // A clip rectangle (in the group's own pixels): children show only inside it.
    if (layer.clip && typeof layer.clip === 'object') {
      const c = layer.clip, cx = num(c.x, 0), cy = num(c.y, 0);
      content = createElement('div', { style: { position: 'absolute', left: cx, top: cy, width: num(c.width, 0), height: num(c.height, 0), overflow: 'hidden' } }, createElement('div', { style: { position: 'absolute', left: -cx, top: -cy } }, content));
    }
  } else return null;
  const style = wrapperStyle(layer, local, w, h);
  if (layer.grade) { const grade = gradeFilter(layer.grade); style.filter = [grade.css, style.filter].filter(Boolean).join(' '); content = [grade.def, content]; }
  return createElement('div', { key, style }, content);
}

/** The scene's transition factor at a frame: 0 fully hidden to 1 fully shown, and the transition that is playing. */
export function transitionAt(scene: Scene, local: number): { progress: number; type: string; direction: string; color?: string; entering: boolean } | undefined {
  const tin = scene.transitionIn, tout = scene.transitionOut, length = scene.durationFrames;
  if (tin && local < tin.durationFrames) return { progress: ease(local / tin.durationFrames, (tin.easing ?? 'easeInOut') as Easing), type: tin.type, direction: tin.direction ?? 'left', color: tin.color, entering: true };
  if (tout && local >= length - tout.durationFrames) return { progress: 1 - ease((local - (length - tout.durationFrames)) / tout.durationFrames, (tout.easing ?? 'easeInOut') as Easing), type: tout.type, direction: tout.direction ?? 'left', color: tout.color, entering: false };
  return undefined;
}

export function sceneStyle(t: ReturnType<typeof transitionAt>, width: number, height: number): CSSProperties {
  const style: CSSProperties = { position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' };
  if (!t) return style;
  const p = t.progress, off = 1 - p, sign = t.entering ? 1 : -1;
  const axis = t.direction === 'left' || t.direction === 'right' ? 'x' : 'y';
  const dist = (axis === 'x' ? width : height) * off * (t.direction === 'left' || t.direction === 'top' ? -1 : 1);
  switch (t.type) {
    case 'fade': style.opacity = p; break;
    case 'whip': style.filter = `blur(${Math.sin(Math.PI * p) * 0.03 * Math.max(width, height)}px)`; style.transform = axis === 'x' ? `translateX(${dist}px)` : `translateY(${dist}px)`; break;
    case 'slide': case 'push': style.transform = axis === 'x' ? `translateX(${dist * (t.entering ? 1 : 1)}px)` : `translateY(${dist}px)`; break;
    case 'zoom': style.opacity = p; style.transform = `scale(${t.entering ? 0.5 + 0.5 * p : 1 + 0.5 * off})`; break;
    case 'blur': style.opacity = p; style.filter = `blur(${off * 30}px)`; break;
    case 'dip': style.opacity = p; break;
    case 'wipe': style.clipPath = t.direction === 'left' ? `inset(0 ${off * 100}% 0 0)` : t.direction === 'right' ? `inset(0 0 0 ${off * 100}%)` : t.direction === 'top' ? `inset(0 0 ${off * 100}% 0)` : `inset(${off * 100}% 0 0 0)`; break;
  }
  void sign;
  return style;
}

/** Draws the composition frame by frame. Every value is a pure function of the current frame, like any other video component. */
export function CompositionView({ composition, assets = {} }: { composition: CompositionData; assets?: Record<string, string> }): ReactElement {
  drawingFps = num(composition.fps, 30);
  const frame = useCurrentFrame();
  const { width, height } = useVideoConfig();
  const urls = new Map(Object.entries(assets));
  const scenes = composition.scenes.map((scene, index) => {
    const start = num(scene.startFrame, 0), local = frame - start;
    if (local < 0 || local >= scene.durationFrames) return null;
    const t = transitionAt(scene, local);
    const ordered = (scene.layers ?? []).slice().sort((a: Layer, b: Layer) => num(a.zIndex, 0) - num(b.zIndex, 0));
    const lastMarkup = ordered.reduce((at: number, layer: Layer, i: number) => (isEngineLayer(layer) ? at : i), -1);
    const draw = (list: Layer[]) => list.map((layer: Layer, i: number) => (isEngineLayer(layer) ? engineLayerElement(layer, `${scene.id}-${layer.id ?? i}`, start, scene.durationFrames, ordered.indexOf(layer) > lastMarkup) : drawLayer(layer, local, `${scene.id}-${layer.id ?? i}`, urls)));
    const children: ReactNode[] = [];
    if (scene.camera) {
      // The renderer's own camera maths: a group that puts the camera's point at the frame's centre, zoomed and turned; fixed layers stay outside it.
      const cam = cameraState(scene.camera, local, width, height);
      children.push(createElement('div', { key: 'camera', style: { position: 'absolute', left: 0, top: 0, width, height, transformOrigin: '0 0', transform: `translate(${width / 2 - cam.x + cam.x}px, ${height / 2 - cam.y + cam.y}px) rotate(${-cam.rotation}deg) scale(${cam.zoom}) translate(${-cam.x}px, ${-cam.y}px)` } }, draw(ordered.filter((layer: Layer) => !layer.fixed))), ...draw(ordered.filter((layer: Layer) => layer.fixed)));
    } else children.push(...draw(ordered));
    // A scene's grade covers everything but the fixed layers: the moving layers sit in a graded group, the fixed ones over it.
    if (scene.grade) {
      const grade = gradeFilter(scene.grade), moving = children.splice(0, children.length);
      children.push(grade.def, createElement('div', { key: 'graded', style: { position: 'absolute', left: 0, top: 0, width, height, filter: grade.css } }, moving));
    }
    if (t && t.type === 'dip') children.push(createElement('div', { key: 'dip', style: { position: 'absolute', inset: 0, background: t.color ?? '#000000', opacity: 1 - t.progress } }));
    const style = sceneStyle(t && t.type === 'dip' ? { ...t, progress: 1 } : t, width, height);
    const opacity = sceneOpacity(local, scene.durationFrames, scene);
    if (opacity !== 1) style.opacity = opacity * Number(style.opacity ?? 1);
    return createElement('div', { key: scene.id ?? index, style }, children);
  });
  // Each scene is also a named Sequence that holds nothing: the video's manifest then lists its scenes (the cuts review draws seams around) like any video written as code.
  const markers = composition.scenes.filter(scene => scene.id !== 'overlay').map((scene, index) => createElement(Sequence, { key: `scene-${scene.id ?? index}`, name: String(scene.name ?? scene.id ?? `Scene ${index + 1}`), from: num(scene.startFrame, 0), durationInFrames: scene.durationFrames, layout: 'none' }));
  return createElement('div', { style: { position: 'absolute', left: 0, top: 0, width, height, overflow: 'hidden' } }, scenes, markers);   // no background here: the renderer paints it (and the texture and grain over it) under every layer
}

/** The video config a generated viewer exports, read from the composition's own data (size, length, background, export, assets and the whole-frame looks). */
export function compositionConfig(composition: CompositionData): Record<string, unknown> {
  const c = composition as any;
  const assets = c.assets ?? [];
  return { id: c.id, name: c.name, width: c.width, height: c.height, fps: c.fps, durationInFrames: c.durationFrames,
    ...(c.background !== undefined ? { background: c.background } : {}), ...(c.export ? { export: c.export } : {}), ...(assets.length ? { assets } : {}),
    ...(c.motionBlur ? { motionBlur: c.motionBlur } : {}), ...(c.grain ? { grain: c.grain } : {}),
    ...(c.texture && c.texture.type !== 'none' ? { texture: c.texture } : {}), ...(c.tempo ? { tempo: c.tempo } : {}),
    ...(Array.isArray(c.scenes) && c.scenes.some((scene: any) => scene.metadata?.storyboard) ? { storyboardRanges: c.scenes.filter((scene: any) => scene.metadata?.storyboard).map((scene: any) => ({ id: scene.id, startFrame: scene.startFrame, durationFrames: scene.durationFrames, storyboard: scene.metadata.storyboard })) } : {}) };
}

/** The sounds in a composition, placed on the whole video's timeline: the view draws no sound, so they ride beside it as the "layers" a video exports. */
export function compositionAudio(composition: CompositionData): any[] {
  const audio: any[] = [];
  const walk = (layers: any[], sceneStart: number) => (layers ?? []).forEach(layer => {
    if (layer.type === 'audio') audio.push({ ...layer, startFrame: (layer.startFrame ?? 0) + sceneStart, ...(layer.endFrame !== undefined ? { endFrame: layer.endFrame + sceneStart } : {}) });
    else if (layer.children) walk(layer.children, sceneStart);
  });
  composition.scenes.forEach((scene: any) => walk(scene.layers, scene.startFrame ?? 0));
  return audio;
}
