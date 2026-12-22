// What the studio's canvas of layers starts from, and the colour and type names a composition may declare as variables.
import { themeTokenNames } from '@ove/schema';

/** The variable names a composition's look is made of: palette, type, texture, motion, transition, layout and density. */
export const themeTokens = themeTokenNames;

/** A new canvas of layers: one empty scene (five seconds) for media and text to be placed in. The data a studio's canvas of layers starts from. */
export function emptyComposition(name: string, width: number, height: number, fps = 30): any {
  return { $schema: './composition.schema.json', version: '1.0', id: name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'video', name, width, height, fps, durationFrames: 'auto', motionBlur: { samples: 4, shutter: 180 }, variables: {}, scenes: [{ id: 'scene-1', name: 'Scene 1', durationFrames: fps * 5, layers: [] }] };
}
