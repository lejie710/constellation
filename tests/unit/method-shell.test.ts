/**
 * The method page's own file and style sheet, before the build fills the
 * page in: its title and description, no script, nothing from another
 * address, the main page's typefaces and colours, and a look for paper.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { METHOD_HEADING, METHOD_PAGE } from '../../src/core/foot-words.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const read = (path: string): string => readFileSync(resolve(ROOT, path), 'utf8');
const html = read(METHOD_PAGE);
const css = read('src/method/method.css');
const mainCss = read('src/styles/page.css');
const main = read('index.html');
/** A sheet without its comments. */
const rules = css.replace(/\/\*.*?\*\//gs, '');

describe('the method page’s shell', () => {
  it('carries a title, a description and link-preview words of its own', () => {
    expect(html).toContain('<title>Constellation | How These Numbers Are Counted</title>');
    expect(html).toContain(
      '<meta property="og:title" content="Constellation | How These Numbers Are Counted" />',
    );
    const description =
      'content="Every rule behind the numbers of Constellation, how each is checked, what was measured and on what, and where the data comes from."';
    expect(html.split(description)).toHaveLength(3);
    expect(html).toContain('<meta property="og:site_name" content="Constellation" />');
    expect(html).toContain('<meta name="twitter:card" content="summary_large_image" />');
    // The title is the page's own heading, in the capitals of a title.
    expect(html.toLowerCase()).toContain(
      `<title>constellation | ${METHOD_HEADING.toLowerCase()}</title>`,
    );
  });

  it('leaves the name, the picture’s tags and its whole text to the build', () => {
    for (const place of ['<!--WORDMARK-->', '<!--LINK_PREVIEW-->', '<!--METHOD-->']) {
      expect(html.split(place)).toHaveLength(2);
    }
    expect(html).not.toMatch(/og:image|og:url/);
  });

  it('has no script at all', () => {
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/\son[a-z]+=/i);
  });

  it('asks for one style sheet and the icons, and nothing from another address', () => {
    const addresses = [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((match) => match[1] ?? '');
    expect(addresses.filter((address) => address.endsWith('.css'))).toEqual([
      '/src/method/method.css',
    ]);
    for (const address of addresses) expect(address).not.toMatch(/^(?:[a-z]+:)?\/\//i);
    expect(rules).not.toMatch(/url\(/i);
    // No picture of the Earth, no data and no script of the main page.
    expect(html).not.toMatch(/main\.ts|\/earth\/|\/data\/|\/stills\/|phone\.css/);
  });

  it('leads home by its name and once more at its end', () => {
    expect(html.match(/<a [^>]*href="\.\/"/g)).toHaveLength(2);
    expect(html).toContain('aria-label="Constellation, to the main page"');
  });

  it('lets a visitor zoom, and lays the page out to the edges of a phone', () => {
    const viewport = /<meta name="viewport" content="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(viewport).toBe(/<meta name="viewport" content="([^"]*)"/.exec(main)?.[1]);
    expect(viewport).not.toMatch(/user-scalable|maximum-scale/);
  });
});

describe('the method page’s style sheet', () => {
  it('takes the typefaces from the main page’s own sheet and imports nothing else', () => {
    expect([...rules.matchAll(/@import ([^;]+);/g)].map((match) => match[1])).toEqual([
      "'../styles/fonts.css'",
    ]);
    for (const family of ['--serif', '--sans', '--mono', '--serif-fit']) {
      expect(rules).toContain(`var(${family})`);
      expect(rules).not.toMatch(new RegExp(`${family}:`));
    }
  });

  it('states the main page’s colours, margins and name size with the main page’s own values', () => {
    const valueIn = (sheet: string, name: string): string | undefined =>
      new RegExp(`\\n  ${name}: ([^;]+);`).exec(sheet)?.[1];
    for (const token of [
      '--space',
      '--ink',
      '--quiet',
      '--hair',
      '--edge',
      '--top',
      '--name-size',
      '--name-base',
    ]) {
      expect(valueIn(mainCss, token), token).toBeDefined();
      expect(valueIn(rules, token), token).toBe(valueIn(mainCss, token));
    }
  });

  it('draws the name as the main page does', () => {
    expect(rules).toMatch(/\.top__name \{[^}]*color: rgba\(244, 238, 227, 0\.8\);/);
    expect(rules).toMatch(/\.top__name svg \{[^}]*height: 0\.9em;/);
    expect(mainCss).toMatch(/\.chrome__name \{[^}]*color: rgba\(244, 238, 227, 0\.8\);/);
    expect(mainCss).toMatch(/\.chrome__name svg \{[^}]*height: 0\.9em;/);
  });

  it('has a look for paper: dark words on white, one column, nothing pinned', () => {
    const print = rules.slice(rules.indexOf('@media print'));
    expect(print).toContain('--space: #fff;');
    expect(print).toContain('--ink: #000;');
    expect(print).toMatch(/\.part > h2 \{[^}]*position: static;/);
    expect(print).toMatch(/\.end \{\s*display: none;/);
  });

  it('has no behaviour that depends on hover, takes no gesture from a finger and prints nothing under 13 pixels', () => {
    const outside = rules.replace(
      /@media \(hover: hover\) and \(pointer: fine\) \{(?:[^{}]*\{[^{}]*\})*\s*\}/g,
      '',
    );
    expect(outside).not.toContain(':hover');
    expect(rules).not.toMatch(/touch-action|overscroll-behavior|user-select/);
    // Every type size on a screen: the least a size can be, where it is stated in pixels.
    const screen = rules.slice(0, rules.indexOf('@media print'));
    const least = [...screen.matchAll(/(?:font-size|--size-[a-z]+): ([^;]+);/g)]
      .map((match) => /(\d+(?:\.\d+)?)px/.exec(match[1] ?? '')?.[1])
      .filter((size) => size !== undefined)
      .map(Number);
    expect(least.length).toBeGreaterThan(8);
    expect(Math.min(...least)).toBeGreaterThanOrEqual(13);
  });
});
