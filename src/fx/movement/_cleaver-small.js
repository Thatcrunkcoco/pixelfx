// Prototype smaller held dragon cleaver for the character animation set: 19 x 8 px (vs the 24 x 11 compacted
// sprite in _cleaver.js), with a shorter, chunkier blade and fewer single-pixel details so it rotates cleanly and
// leaves more room in dual-wield swings. Same blade/hilt palette, character map and grip convention as _cleaver.js,
// and drawn from a pre-cleaned discrete angle sheet so the blade never re-rasterizes between steps.

import { CLEAVER_BLADE, CLEAVER_HILT, cleaverPalette, makeCleanSprite } from "./_cleaver.js";

// 19 x 8 Dragon cleaver compacted for animation: 0-3 blade dark to bright, a-e hilt dark to bright.
const ROWS = [
  "..................3",
  ".................22",
  "................202",
  "....ddccd.322222002",
  "bccddecdb220000002.",
  "abbccdccb000000022.",
  ".....cdbb00000022..",
  "......ab..1.011....",
];
const GX = 4, GY = 4; // grip cell in the sprite

export const CLEAVER_SMALL = { rows: ROWS, gx: GX, gy: GY, w: ROWS[0].length, h: ROWS.length };

const pixelsAt = makeCleanSprite(ROWS, GX, GY);

/** Angle-sheet step: 7.5 degrees, so the whole circle is 48 cleaned sprites; drawing snaps to the nearest one. */
export const CLEAVER_SMALL_STEP = Math.PI / 24;
const sheet = new Map();

/** Clean pixel offsets of the small cleaver at the sheet angle nearest `angle`, as [dx, dy, paletteIndex]. */
export function smallCleaverPixels(angle) {
  const key = Math.round(angle / CLEAVER_SMALL_STEP);
  let list = sheet.get(key);
  if (!list) {
    list = pixelsAt(key * CLEAVER_SMALL_STEP);
    sheet.set(key, list);
  }
  return list;
}

/** Draw the small held cleaver at a local hand pixel, angle in screen radians, snapped to the angle sheet. */
export function drawCleaverSmall(p, x, y, angle, pal) {
  for (const [dx, dy, i] of smallCleaverPixels(angle)) p.px(x + dx, y + dy, pal[i]);
}

export const smallCleaverPal = (o) => cleaverPalette(o?.blade ?? CLEAVER_BLADE, o?.hilt ?? CLEAVER_HILT);
