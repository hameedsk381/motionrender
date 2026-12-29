import type { TextNote } from '@ove/graphics';

// Counters, scene names and timecodes set small at the edge of the frame belong to a slide deck, not a film.
// Only the edge and only small type: "9/10" or "24/7" as the point of a picture is content.
const counter = /^(\d{1,2})\s*\/\s*(\d{1,2})$/;
const numbered = /^0\d\s*[/|·.:—–-]\s*\p{L}/u;
const named = /^(?:scene|chapter|part|act|section|slide)\s+(?:\d{1,2}|[ivx]{1,4})\b/i;
const timecode = /^\d{2}:\d{2}:\d{2}(?:[:;.]\d{2})?$/;

/** The words of a label that reads as slide furniture, or undefined when the text is something else. */
export function slideFurniture(note: Pick<TextNote, 'text' | 'y0' | 'y1' | 'size'>, width: number, height: number): string | undefined {
  const text = note.text.replace(/\s+/g, ' ').trim();
  if (text.length > 32 || note.size > Math.min(width, height) * 0.045) return undefined;
  if (note.y0 > height * 0.14 && note.y1 < height * 0.86) return undefined;
  const count = counter.exec(text);
  if (count) return Number(count[1]) >= 1 && Number(count[1]) <= Number(count[2]) && Number(count[2]) <= 20 ? text : undefined;
  return numbered.test(text) || named.test(text) || timecode.test(text) ? text : undefined;
}
