/**
 * The phone layout's style rules, read as text: what a phone needs from them
 * and what they must never do. What the rules lay out is held by the
 * end-to-end tests in `tests/e2e/phone.spec.ts`.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHONE_QUERY, SIDEWAYS_QUERY } from '../../src/core/device-level.ts';
import { STILL_PLACES, stillFile } from '../../src/still/still.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');
const phone = read('public/phone.css');
const SHEETS = [
  'public/phone.css',
  'src/styles/page.css',
  'src/styles/chrome.css',
  'src/dashboard/dashboard.css',
  'src/ask/ask.css',
  'src/chrome/foot.css',
  'src/still/still.css',
];
/** A sheet without its comments. */
const rules = (path: string): string => read(path).replace(/\/\*.*?\*\//gs, '');

describe('the phone layout’s sheet', () => {
  it('applies by the two queries the script reads, and by nothing else', () => {
    const queries = [...rules('public/phone.css').matchAll(/@media ([^{]+)\{/g)].map((match) =>
      (match[1] ?? '').trim(),
    );
    expect(new Set(queries)).toEqual(new Set([PHONE_QUERY, SIDEWAYS_QUERY]));
  });

  it('wins over the page’s own sheet whichever arrives first: every selector begins with html', () => {
    const selectors = [...rules('public/phone.css').matchAll(/(?:^|[{}])\s*([^{}@]+)\{/g)]
      .flatMap((match) => (match[1] ?? '').split(','))
      .map((selector) => selector.trim())
      .filter((selector) => selector !== '');
    expect(selectors.length).toBeGreaterThan(40);
    for (const selector of selectors) expect(selector).toMatch(/^html\b/);
  });

  it('keeps the picture as tall as the large viewport and every pinned block as tall as the small one', () => {
    expect(phone).toMatch(/html \.stage \{[^}]*height: 100lvh;/);
    expect(phone).toMatch(/--screen: 100vh;[^}]*--screen: 100svh;/);
    expect(phone).not.toContain('dvh');
  });

  it('pads the words away from the notch and the home indicator', () => {
    for (const side of ['top', 'bottom', 'left', 'right']) {
      expect(phone).toContain(`env(safe-area-inset-${side}, 0px)`);
    }
    expect(phone).toMatch(/--top: calc\(max\(22px, calc\(var\(--safe-t\) \+ 8px\)\)/);
    expect(phone).toMatch(/--credit: max\(10px, calc\(var\(--safe-b\) \+ 2px\)\)/);
  });

  it('leaves a finger on the picture to scroll the page and two fingers to zoom', () => {
    expect(phone).toMatch(
      /html \.stage,\s*html \.stage canvas,\s*html \.stage img \{\s*touch-action: pan-y pinch-zoom;/,
    );
  });

  it('sets the sentence between 29 and 37 pixels, by the window’s width', () => {
    expect(phone).toContain('--size-sentence: calc(clamp(29px, 8.5vw, 37px) * var(--serif-fit));');
  });
});

describe('every sheet of the page', () => {
  it('leaves overscroll and pull-to-refresh to the browser: the page is a scrolling document', () => {
    for (const sheet of SHEETS) expect(rules(sheet)).not.toContain('overscroll-behavior');
  });

  it('gives the questions the picture\u2019s rule for a finger, and their SQL a box that scrolls', () => {
    const ask = read('src/ask/ask.css');
    const phonePart = ask.slice(ask.lastIndexOf('@media (max-width: 760px)'));
    expect(phonePart).toMatch(/\n {2}\.ask \{\s*touch-action: pan-y pinch-zoom;/);
    expect(phonePart).toMatch(
      /\.ask__sql pre \{[^}]*max-height: 38svh;[^}]*overflow-y: auto;[^}]*touch-action: pan-y;/,
    );
  });

  it('never takes every gesture from a finger', () => {
    for (const sheet of SHEETS) expect(rules(sheet)).not.toMatch(/touch-action:\s*none/);
  });

  it('has no behaviour that depends on hover: every hover rule is behind a hover query', () => {
    for (const sheet of SHEETS) {
      const outside = rules(sheet).replace(
        /@media \(hover: hover\) and \(pointer: fine\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g,
        '',
      );
      expect(outside).not.toContain(':hover');
    }
  });

  it('prints nothing on a phone under 12 pixels', () => {
    for (const sheet of ['public/phone.css', 'src/dashboard/dashboard.css', 'src/ask/ask.css']) {
      const text = rules(sheet);
      const from = sheet === 'public/phone.css' ? 0 : text.lastIndexOf('@media (max-width: 760px)');
      const sizes = [...text.slice(from).matchAll(/font-size: ([\d.]+)px/g)].map((match) =>
        Number(match[1]),
      );
      expect(sizes.length).toBeGreaterThan(3);
      expect(Math.min(...sizes)).toBeGreaterThanOrEqual(12);
    }
  });
});

describe('the still pictures', () => {
  const record = JSON.parse(read('public/stills/stills.json')) as {
    made_ms: number;
    drawn: number;
    above: number;
    files: { path: string; bytes: number; sha256: string }[];
  };

  it('exist for every place in both shapes, as the record lists them', () => {
    const wanted = [false, true].flatMap((tall) =>
      STILL_PLACES.map((place) => `public/stills/${stillFile(place, tall)}`),
    );
    expect(record.files.map((file) => file.path).sort()).toEqual(wanted.sort());
    for (const file of record.files) {
      const bytes = readFileSync(resolve(ROOT, file.path));
      expect(bytes.length).toBe(file.bytes);
      expect(createHash('sha256').update(bytes).digest('hex')).toBe(file.sha256);
    }
  });

  it('record the instant they were made and what the page drew then', () => {
    expect(record.made_ms).toBeGreaterThan(Date.UTC(2026, 0, 1));
    expect(record.drawn).toBeGreaterThan(20_000);
    expect(record.above).toBeGreaterThan(0);
    expect(record.above).toBeLessThan(record.drawn);
  });
});
