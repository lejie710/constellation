// Draws the name and the tab icon as SVG paths from the serif the site ships.
//
//   node tools/draw-logo.mjs            writes the files below
//   node tools/draw-logo.mjs --check    exits 1 if a file differs from what this script gives
//
// Writes:
//   src/assets/wordmark.svg       the name, top left of every screen (written into index.html by the build)
//   public/favicon.svg            the tab icon: a serif C on a dark tile with an amber point
//   src/assets/icon-large.svg     the same icon for large sizes, rounded tile
//   src/assets/icon-touch.svg     the same on a square tile, for a phone's home screen
//
// Neither drawing is a picture made elsewhere: the letters are the outlines of
// Newsreader at regular weight, read from public/fonts/newsreader-latin-400-normal.woff2
// with the fontkit package and written as path data, so the name is on the page
// before any typeface has loaded. The dot of the "i" is taken off the letter and
// put back in amber. tools/draw-icons.mjs turns the icon drawings into PNG files.
//
// Units are the typeface's own, 2000 to the em.
import { Buffer } from 'node:buffer';
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import * as fontkit from 'fontkit';

const ROOT = resolve(import.meta.dirname, '..');
const FONT_FILE = 'public/fonts/newsreader-latin-400-normal.woff2';

const WORD = 'Constellation';
/** The page's ink, amber and background (src/styles/page.css). */
const INK = '#f4eee3';
const WARM = '#ffb24d';
const SPACE = '#010207';

/**
 * The drawing box of the name, in font units above the baseline. The box is
 * 1800 units tall and the baseline lies 1760 units down it; the style sheet
 * sets the name by these two figures.
 */
const BOX_TOP = 1760;
const BOX_BOTTOM = -40;

/**
 * The name is set for a small size, as text type is: every letter stands
 * this much further from the one before than the typeface's own spacing.
 */
const TRACK_UNITS = 30;
/** One correction made by eye: the capital C is open on its right, so the o is drawn closer to it. */
const PAIR_UNITS = { Co: -16 };
/** The dot of the i, drawn this much larger than the typeface's, growing upward from its own foot. */
const POINT_SCALE = 1.14;

/**
 * The tab icon, on a tile of 512 units. The typeface is shipped at regular
 * weight only, so the C is made heavier with an outline of its own colour:
 * much heavier for the small sizes, where a regular C would be a hairline.
 */
const TILE = 512;
const TILE_CORNER = 104;
const ICONS = {
  small: { tall: 388, strokeUnits: 26, pointRadius: 50 },
  large: { tall: 336, strokeUnits: 8, pointRadius: 34 },
};
/** The C is open on the right, so it is set this share of the tile right of centre. */
const ICON_SHIFT = 0.018;
/** The point sits in the C's opening, this share of the C's width right of the tile's middle. */
const ICON_POINT_AT = 0.17;

const font = fontkit.openSync(resolve(ROOT, FONT_FILE));

/** A number as path data writes it: one decimal place, none when it is whole. */
const num = (value) => {
  const text = value.toFixed(1);
  return text.endsWith('.0') ? text.slice(0, -2) : text;
};

/** A glyph as contours, each a list of path commands in font units. */
const contoursOf = (glyph) => {
  const contours = [];
  let current = [];
  for (const { command, args } of glyph.path.commands) {
    current.push({ command, args });
    if (command === 'closePath') {
      contours.push(current);
      current = [];
    }
  }
  return contours;
};

const boundsOf = (contour) => {
  const xs = [];
  const ys = [];
  for (const { args } of contour) {
    for (let i = 0; i < args.length; i += 2) {
      xs.push(args[i]);
      ys.push(args[i + 1]);
    }
  }
  return {
    minX: Math.min(...xs),
    minY: Math.min(...ys),
    maxX: Math.max(...xs),
    maxY: Math.max(...ys),
  };
};

/** Contours as path data through the matrix (a, 0, 0, d, e, f): x' = a x + e, y' = d y + f. */
const pathData = (contours, [a, d, e, f]) => {
  let out = '';
  let lastX = null;
  let lastY = null;
  const at = (x, y) => [num(a * x + e), num(d * y + f)];
  for (const contour of contours) {
    for (const { command, args } of contour) {
      if (command === 'moveTo') {
        const [x, y] = at(args[0], args[1]);
        out += `M${x} ${y}`;
        [lastX, lastY] = [x, y];
      } else if (command === 'lineTo') {
        const [x, y] = at(args[0], args[1]);
        if (x === lastX && y === lastY) continue;
        if (x === lastX) out += `V${y}`;
        else if (y === lastY) out += `H${x}`;
        else out += `L${x} ${y}`;
        [lastX, lastY] = [x, y];
      } else if (command === 'quadraticCurveTo') {
        const [cx, cy] = at(args[0], args[1]);
        const [x, y] = at(args[2], args[3]);
        out += `Q${cx} ${cy} ${x} ${y}`;
        [lastX, lastY] = [x, y];
      } else if (command === 'bezierCurveTo') {
        const [c1x, c1y] = at(args[0], args[1]);
        const [c2x, c2y] = at(args[2], args[3]);
        const [x, y] = at(args[4], args[5]);
        out += `C${c1x} ${c1y} ${c2x} ${c2y} ${x} ${y}`;
        [lastX, lastY] = [x, y];
      } else if (command === 'closePath') {
        out += 'Z';
        lastX = null;
        lastY = null;
      }
    }
  }
  return out;
};

/** The name: its letters, the amber point, and the box trimmed to the ink at both ends. */
const wordmark = () => {
  // The typeface's own spacing and kerning, as its layout tables give them.
  const run = font.layout(WORD);
  const letters = [];
  let point = '';
  let x = 0;
  let left = 0;
  let right = 0;
  run.glyphs.forEach((glyph, index) => {
    const letter = WORD[index];
    if (index > 0) x += TRACK_UNITS + (PAIR_UNITS[WORD[index - 1] + letter] ?? 0);
    const contours = contoursOf(glyph);
    const matrix = [1, -1, x, BOX_TOP];
    if (letter === 'i') {
      const dot = contours.filter((contour) => boundsOf(contour).minY > font.xHeight);
      const stem = contours.filter((contour) => boundsOf(contour).minY <= font.xHeight);
      if (dot.length !== 1 || stem.length !== 1) {
        throw new Error('The i is expected to be one stem and one dot');
      }
      letters.push(pathData(stem, matrix));
      const box = boundsOf(dot[0]);
      const cx = (box.minX + box.maxX) / 2;
      const cy = (box.minY + box.maxY) / 2;
      const k = POINT_SCALE;
      const lift = (k - 1) * (cy - box.minY);
      point = pathData(dot, [k, -k, x + cx - k * cx, BOX_TOP - (cy + lift) + k * cy]);
    } else {
      letters.push(pathData(contours, matrix));
    }
    const ink = contours.map(boundsOf);
    if (index === 0) left = Math.min(...ink.map((box) => box.minX));
    if (index === run.glyphs.length - 1) right = x + Math.max(...ink.map((box) => box.maxX));
    x += run.positions[index].xAdvance;
  });
  const box = `${num(left)} 0 ${num(right - left)} ${String(BOX_TOP - BOX_BOTTOM)}`;
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${box}" aria-hidden="true" focusable="false">` +
    `<path fill="currentColor" d="${letters.join(' ')}"/><path fill="${WARM}" d="${point}"/></svg>\n`
  );
};

/** The icon: the C on the dark tile, heavier by an outline, the amber point in its opening. */
const icon = (master, corner) => {
  const { tall, strokeUnits, pointRadius } = ICONS[master];
  const contours = contoursOf(font.glyphForCodePoint('C'.codePointAt(0)));
  const boxes = contours.map(boundsOf);
  const minX = Math.min(...boxes.map((box) => box.minX));
  const maxX = Math.max(...boxes.map((box) => box.maxX));
  const minY = Math.min(...boxes.map((box) => box.minY));
  const maxY = Math.max(...boxes.map((box) => box.maxY));
  // The outline adds half its width on every side: the letter is drawn that much smaller, so the whole keeps its height.
  const k = (tall - strokeUnits) / (maxY - minY);
  const wide = (maxX - minX) * k;
  const middle = TILE / 2;
  const d = pathData(contours, [
    k,
    -k,
    middle - wide / 2 + ICON_SHIFT * TILE - minX * k,
    middle + (tall - strokeUnits) / 2 + minY * k,
  ]);
  const pointX = middle + ICON_SHIFT * TILE + ICON_POINT_AT * (wide + strokeUnits);
  return (
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${String(TILE)} ${String(TILE)}">` +
    `<rect width="${String(TILE)}" height="${String(TILE)}" rx="${String(corner)}" fill="${SPACE}"/>` +
    `<path fill="${INK}" stroke="${INK}" stroke-width="${String(strokeUnits)}" stroke-linejoin="round" d="${d}"/>` +
    `<circle cx="${num(pointX)}" cy="${String(middle)}" r="${String(pointRadius)}" fill="${WARM}"/></svg>\n`
  );
};

const files = {
  'src/assets/wordmark.svg': wordmark(),
  'public/favicon.svg': icon('small', TILE_CORNER),
  'src/assets/icon-large.svg': icon('large', TILE_CORNER),
  'src/assets/icon-touch.svg': icon('large', 0),
};

const check = process.argv.includes('--check');
let different = 0;
for (const [path, text] of Object.entries(files)) {
  const file = resolve(ROOT, path);
  let old;
  try {
    old = readFileSync(file, 'utf8');
  } catch {
    old = null;
  }
  if (check) {
    if (old !== text) {
      different++;
      console.log(`DIFFERENT ${path}`);
    }
    continue;
  }
  writeFileSync(file, text);
  console.log(
    `${old === text ? 'unchanged' : 'written  '} ${path} ${String(Buffer.byteLength(text))} bytes`,
  );
}
if (check) {
  console.log(
    different > 0
      ? 'CHECK FAILED'
      : `CHECK OK: ${String(Object.keys(files).length)} files are what the script gives`,
  );
  process.exit(different > 0 ? 1 : 0);
}
