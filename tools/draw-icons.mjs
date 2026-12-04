// Makes the PNG icons from the icon drawings of tools/draw-logo.mjs.
//
//   node tools/draw-icons.mjs
//
// Writes into public/:
//   favicon-16.png, favicon-32.png   from public/favicon.svg (the heavier drawing for small sizes)
//   apple-touch-icon.png (180)       from src/assets/icon-touch.svg (a square tile: the phone rounds it)
//   icon-512.png                     from src/assets/icon-large.svg
//
// Each drawing is shown in the Chrome already installed on the machine, headless,
// at exactly the size asked for, and the picture of it is saved. No address is
// asked for: the drawing is given to the page as text.
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');

const ICONS = [
  { from: 'public/favicon.svg', to: 'public/favicon-16.png', sizePx: 16 },
  { from: 'public/favicon.svg', to: 'public/favicon-32.png', sizePx: 32 },
  { from: 'src/assets/icon-touch.svg', to: 'public/apple-touch-icon.png', sizePx: 180 },
  { from: 'src/assets/icon-large.svg', to: 'public/icon-512.png', sizePx: 512 },
];

const browser = await chromium.launch({ channel: 'chrome', headless: true });
try {
  for (const { from, to, sizePx } of ICONS) {
    const svg = readFileSync(resolve(ROOT, from), 'utf8');
    const page = await browser.newPage({
      viewport: { width: sizePx, height: sizePx },
      deviceScaleFactor: 1,
    });
    await page.setContent(
      `<!doctype html><style>html,body{margin:0;background:transparent}svg{display:block;width:${String(sizePx)}px;height:${String(sizePx)}px}</style>${svg}`,
    );
    const png = await page.screenshot({ omitBackground: true, type: 'png' });
    writeFileSync(resolve(ROOT, to), png);
    console.log(`written ${to} ${String(png.length)} bytes`);
    await page.close();
  }
} finally {
  await browser.close();
}
