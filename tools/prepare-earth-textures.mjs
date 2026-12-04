// Makes the web-sized Earth pictures from the two NASA originals in data/raw/nasa.
//
//   node tools/prepare-earth-textures.mjs
//
// The originals are far larger than a page should send (13500 and 5400 pixels
// wide). Each is scaled down, with the browser's high-quality resampling, to
// the widths in SIZES and saved as JPEG in public/earth/. The record
// public/earth/textures.json names each source with its SHA-256, each output
// with its size and SHA-256, and the browser that did the scaling: another
// browser version can encode other bytes, so the outputs are committed and the
// record says what made them.
//
// The scaling runs in the installed Chrome, headless, on a blank page. Nothing
// is requested from any network.
/* global atob, btoa, createImageBitmap, Blob, OffscreenCanvas, Buffer */
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'public/earth');

/** The two pictures: the lit Earth by day, and the city lights by night. */
const SOURCES = [
  { key: 'day', path: 'data/raw/nasa/world.topo.bathy.200412.3x5400x2700.jpg' },
  { key: 'night', path: 'data/raw/nasa/BlackMarble_2016_3km.jpg' },
];

/**
 * Widths in pixels; the height is half the width. 4096 is what a desktop
 * picture draws. 1024 is small enough to arrive with the first screen on a
 * slow connection, and is what a phone will draw.
 */
const SIZES = [
  { width: 4096, quality: 0.8 },
  { width: 1024, quality: 0.6 },
];

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const page = await browser.newPage();
await page.goto('about:blank');
await mkdir(OUT, { recursive: true });

const record = {
  made_by: 'node tools/prepare-earth-textures.mjs',
  browser: `Chrome ${browser.version()}`,
  sources: [],
  outputs: [],
};

for (const source of SOURCES) {
  const bytes = await readFile(resolve(ROOT, source.path));
  record.sources.push({ path: source.path, bytes: bytes.length, sha256: sha256(bytes) });
  for (const size of SIZES) {
    const base64 = await page.evaluate(
      async ({ data, width, quality }) => {
        const raw = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([raw], { type: 'image/jpeg' }), {
          resizeWidth: width,
          resizeHeight: width / 2,
          resizeQuality: 'high',
        });
        const canvas = new OffscreenCanvas(width, width / 2);
        canvas.getContext('2d').drawImage(bitmap, 0, 0);
        const blob = await canvas.convertToBlob({ type: 'image/jpeg', quality });
        const out = new Uint8Array(await blob.arrayBuffer());
        let text = '';
        for (let i = 0; i < out.length; i += 0x8000) {
          text += String.fromCharCode(...out.subarray(i, i + 0x8000));
        }
        return btoa(text);
      },
      { data: bytes.toString('base64'), width: size.width, quality: size.quality },
    );
    const out = Buffer.from(base64, 'base64');
    const name = `${source.key}-${String(size.width)}.jpg`;
    await writeFile(resolve(OUT, name), out);
    record.outputs.push({
      path: `public/earth/${name}`,
      from: source.path,
      width: size.width,
      height: size.width / 2,
      jpeg_quality: size.quality,
      bytes: out.length,
      sha256: sha256(out),
    });
    console.log(`${name}: ${String(out.length)} bytes`);
  }
}

await browser.close();
await writeFile(resolve(OUT, 'textures.json'), `${JSON.stringify(record, null, 2)}\n`);
