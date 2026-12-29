// Gets a drawn character ready to act: takes the page (or a flat key colour) away from around each drawing, finds the eyes and the mouth, and makes a copy without
// the mouth so another can be drawn there. Pure pixel work on RGBA buffers, so it is the same on every machine; reading and writing files is in character-command.ts.
export type Picture = { data: Uint8Array; width: number; height: number };
export type Spot = { x: number; y: number; w: number; h: number };
type Piece = Spot & { cells: number[] };

const light = (d: Uint8Array, i: number) => Math.min(d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!), dark = (d: Uint8Array, i: number) => Math.max(d[i * 4]!, d[i * 4 + 1]!, d[i * 4 + 2]!);

/** A mask made larger by r pixels each way. */
function grow(mask: Uint8Array, w: number, h: number, r: number): Uint8Array {
  const across = new Uint8Array(mask.length), out = new Uint8Array(mask.length);
  for (let y = 0; y < h; y++) for (let x = 0, last = -1e9; x < w + r; x++) { if (x < w && mask[y * w + x]) { last = x; for (let k = Math.max(0, x - r); k < x; k++) across[y * w + k] = 1; } if (x < w && x - last <= r) across[y * w + x] = 1; }
  for (let x = 0; x < w; x++) for (let y = 0, last = -1e9; y < h; y++) { if (across[y * w + x]) { last = y; for (let k = Math.max(0, y - r); k < y; k++) out[k * w + x] = 1; } if (y - last <= r) out[y * w + x] = 1; }
  return out;
}

/** The flat colour the drawing stands on, read from its corners: 'white' for a page, a colour to key out, or 'clear' when it is cut out already. */
export function groundOf({ data, width, height }: Picture): 'white' | 'clear' | [number, number, number] | undefined {
  const corners = [0, width - 1].map(x => 2 * width + Math.min(width - 3, Math.max(2, x)));   // the top corners: a figure often stands on the bottom edge
  if (corners.every(i => data[i * 4 + 3]! < 20)) return 'clear';
  if (corners.every(i => light(data, i) > 232)) return 'white';
  const [a, b] = corners.map(i => [data[i * 4]!, data[i * 4 + 1]!, data[i * 4 + 2]!]) as [number[], number[]];
  return a.every((v, k) => Math.abs(v - b[k]!) < 24) && Math.max(...a) - Math.min(...a) > 90 ? a.map((v, k) => Math.round((v + b[k]!) / 2)) as [number, number, number] : undefined;
}

/** Clears a flat key colour (green, say), and takes its tint out of the edges. */
export function keyOut({ data, width, height }: Picture, [r, g, b]: [number, number, number]): void {
  for (let i = 0; i < width * height; i++) {
    const p = i * 4, far = Math.hypot(data[p]! - r, data[p + 1]! - g, data[p + 2]! - b), a = Math.max(0, Math.min(1, (far - 60) / 90));
    if (a < 1) for (const [k, key] of [r, g, b].entries()) data[p + k] = a === 0 ? 0 : Math.max(0, Math.min(255, Math.round((data[p + k]! - key * (1 - a)) / a)));
    data[p + 3] = Math.round(data[p + 3]! * a);
  }
}

/** Clears the white page around an outlined drawing, and inside the gaps named (a point in each: between an arm and the body). A break in the outline of up to 4 pixels does not let the page in. */
export function clearPage({ data, width: w, height: h }: Picture, gaps: [number, number][] = []): void {
  const n = w * h, ink = new Uint8Array(n);
  for (let i = 0; i < n; i++) ink[i] = light(data, i) < 225 ? 1 : 0;
  const wall = grow(ink, w, h, 2), seen = new Uint8Array(n), stack: number[] = [];
  const start = (i: number) => { if (!wall[i] && !seen[i]) { seen[i] = 1; stack.push(i); } };
  for (let x = 0; x < w; x++) start(x);
  for (let y = 0; y < h; y++) { start(y * w); start(y * w + w - 1); }
  for (const [x, y] of gaps) start(Math.round(y) * w + Math.round(x));
  while (stack.length) { const i = stack.pop()!, x = i % w; if (x) start(i - 1); if (x < w - 1) start(i + 1); if (i >= w) start(i - w); if (i < n - w) start(i + w); }
  const near = grow(seen, w, h, 4);
  for (let i = 0; i < n; i++) {
    const p = i * 4, v = light(data, i);
    if (near[i]) { const a = Math.max(0, Math.min(1, (238 - v) / 200)); data[p + 3] = Math.round(a * 255); if (a < 1) data[p] = data[p + 1] = data[p + 2] = 0; }   // the edge is ink over paper: keep the ink
    else if (v > 236) data[p] = data[p + 1] = data[p + 2] = 255;                                                                                             // the faint texture of the paper
  }
}

function pieces({ data, width: w, height: h }: Picture, limit: number, top: number, bottom: number): Piece[] {
  const n = w * h, on = new Uint8Array(n), done = new Uint8Array(n), out: Piece[] = [];
  for (let i = 0; i < n; i++) on[i] = data[i * 4 + 3]! > 200 && dark(data, i) < limit ? 1 : 0;
  for (let s = top * w; s < bottom * w; s++) {
    if (!on[s] || done[s]) continue;
    const stack = [s], cells: number[] = []; let l = w, t = h, r = 0, b = 0; done[s] = 1;
    while (stack.length) { const i = stack.pop()!, x = i % w, y = (i / w) | 0; cells.push(i); if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y;
      for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < n && on[j] && !done[j]) { done[j] = 1; stack.push(j); } }
    out.push({ cells, x: (l + r) / 2, y: (t + b) / 2, w: r - l + 1, h: b - t + 1 });
  }
  return out;
}

export type Face = { eyes: Spot[]; mouth?: Spot; skin: string; ink: string };
const hex = (d: Uint8Array, i: number) => `#${[0, 1, 2].map(k => d[i * 4 + k]!.toString(16).padStart(2, '0')).join('')}`;
const spot = ({ x, y, w, h }: Spot): Spot => ({ x, y, w, h });

/** Finds two plain dark eyes side by side and the mouth under them (dark lines there that touch no other line). Undefined when there are no such eyes: closed, turned away, or drawn with whites. */
export function findFace(picture: Picture): { face: Face; mouthCells: number[] } | undefined {
  const { data, width: w, height: h } = picture;
  const ovals = pieces(picture, 70, 0, Math.round(h * 0.75)).filter(p => p.cells.length > w * h * 0.00004 && p.cells.length < w * h * 0.01 && p.cells.length > 0.66 * p.w * p.h && p.h / p.w > 0.8 && p.h / p.w < 5);
  let eyes: [Piece, Piece] | undefined, best = 0;
  for (const a of ovals) for (const b of ovals) {
    const gap = b.x - a.x, size = Math.min(a.cells.length, b.cells.length) / Math.max(a.cells.length, b.cells.length);
    if (gap < 1.6 * a.w || gap > 9 * Math.max(a.w, a.h) || Math.abs(a.y - b.y) > 0.35 * gap || size < 0.55) continue;
    const score = size * Math.sqrt(a.cells.length + b.cells.length);
    if (score > best) { best = score; eyes = [a, b]; }
  }
  if (!eyes) return undefined;
  const [a, b] = eyes, gap = b.x - a.x, cx = (a.x + b.x) / 2, ey = (a.y + b.y) / 2, eh = Math.max(a.h, b.h);
  const found = pieces(picture, 115, Math.max(0, Math.round(ey)), Math.min(h, Math.round(ey + gap * 1.8))).filter(p => p !== a && p !== b && p.cells.length > a.cells.length * 0.04
    && Math.abs(p.x - cx) < gap * 0.8 && p.y > ey + eh * 0.52 && p.y < ey + gap * 1.5 && p.w < gap * 1.5 && p.h < gap * 1.2);
  // The skin is what lies around both eyes, by majority: a nose, a cheek or a brow under one of the points does not decide it.
  const around = eyes.flatMap(eye => [[-1.1, 0], [1.1, 0], [-0.8, 0.5], [0.8, 0.5], [0, 0.75], [-0.9, -0.3], [0.9, -0.3]].map(([dx, dy]) => Math.min(h - 1, Math.round(eye.y + dy! * eye.h)) * w + Math.max(0, Math.min(w - 1, Math.round(eye.x + dx! * eye.w)))));
  const near = (i: number, j: number) => [0, 1, 2].every(k => Math.abs(data[i * 4 + k]! - data[j * 4 + k]!) < 14), votes = around.map(i => around.filter(j => near(i, j)).length);
  const face: Face = { eyes: [spot(a), spot(b)], skin: hex(data, around[votes.indexOf(Math.max(...votes))]!), ink: hex(data, Math.round(a.y) * w + Math.round(a.x)) };
  if (found.length) {
    const l = Math.min(...found.map(p => p.x - p.w / 2)), r = Math.max(...found.map(p => p.x + p.w / 2)), t = Math.min(...found.map(p => p.y - p.h / 2)), u = Math.max(...found.map(p => p.y + p.h / 2));
    face.mouth = { x: (l + r) / 2, y: (t + u) / 2, w: r - l, h: u - t };
  }
  return { face, mouthCells: found.flatMap(p => p.cells) };
}

/** A copy of the drawing with the mouth painted over in the skin colour. Other lines in the way (the chin, a hand) stay. */
export function withoutMouth({ data, width: w, height: h }: Picture, face: Face, mouthCells: number[]): Picture {
  const out = Uint8Array.from(data), own = new Uint8Array(w * h), other = new Uint8Array(w * h), { x, y, w: mw, h: mh } = face.mouth!, pad = 6;
  for (const i of mouthCells) own[i] = 1;
  const zone = grow(own, w, h, pad), x0 = Math.max(0, Math.floor(x - mw / 2) - pad), x1 = Math.min(w - 1, Math.ceil(x + mw / 2) + pad), y0 = Math.max(0, Math.floor(y - mh / 2) - pad), y1 = Math.min(h - 1, Math.ceil(y + mh / 2) + pad);
  const inside = (i: number) => { const px = i % w, py = (i / w) | 0; return px > x - mw / 2 && px < x + mw / 2 && py > y - mh / 2 && py < y + mh / 2; };
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) { const i = py * w + px; if (!zone[i] && !inside(i) && dark(data, i) < 115) other[i] = 1; }
  const keep = grow(other, w, h, 3), skin = [1, 3, 5].map(k => Number.parseInt(face.skin.slice(k, k + 2), 16));
  for (let py = y0; py <= y1; py++) for (let px = x0; px <= x1; px++) { const i = py * w + px; if ((zone[i] || inside(i)) && !keep[i]) for (let k = 0; k < 3; k++) out[i * 4 + k] = skin[k]!; }
  return { data: out, width: w, height: h };
}
