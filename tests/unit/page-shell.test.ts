/**
 * The page's own file, before the build fills it in: the agreed public
 * wording, the line for a browser without JavaScript, and nothing fetched
 * from another address.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = resolve(import.meta.dirname, '../..');
const html = readFileSync(resolve(ROOT, 'index.html'), 'utf8');
const css = ['fonts.css', 'page.css']
  .map((name) => readFileSync(resolve(ROOT, 'src/styles', name), 'utf8'))
  .join('\n');

describe('the page shell', () => {
  it('carries the agreed title', () => {
    expect(html).toContain('<title>Constellation | What Is Over Penang Right Now</title>');
  });

  it('leaves the number of the description to the build', () => {
    const sentence =
      'content="About %OBJECTS_ROUNDED% objects in orbit, where each one is this second, seen from Penang."';
    expect(html.split(sentence)).toHaveLength(3);
    expect(html).not.toMatch(/About [\d,]+ objects/);
  });

  it('states the sentence in the page itself, with a place for the number', () => {
    expect(html.replace(/\s+/g, ' ')).toContain(
      'Right now, <span class="num num--above" id="count" aria-busy="true"></span> objects are above <span id="where">Penang</span>.',
    );
  });

  it('says what is missing to a browser without JavaScript', () => {
    expect(html.replace(/\s+/g, ' ')).toMatch(/<noscript>.*needs JavaScript\..*<\/noscript>/);
  });

  it('asks for nothing from another address', () => {
    const addresses = [...html.matchAll(/(?:href|src)="([^"]*)"/g)].map((match) => match[1] ?? '');
    expect(addresses.length).toBeGreaterThan(5);
    for (const address of addresses) expect(address).not.toMatch(/^(?:[a-z]+:)?\/\//i);
    expect(css).not.toMatch(/url\(\s*['"]?(?:[a-z]+:)?\/\//i);
    expect(css).not.toContain('@import');
  });

  it('ships every typeface it names, with its licence', () => {
    const named = [...css.matchAll(/url\('\/fonts\/([^']+)'\)/g)].map((match) => match[1] ?? '');
    expect(named).toHaveLength(5);
    for (const file of named) {
      expect(readFileSync(resolve(ROOT, 'public/fonts', file)).length).toBeGreaterThan(10_000);
    }
    for (const licence of ['Newsreader', 'SofiaSans', 'CascadiaMono']) {
      expect(
        readFileSync(resolve(ROOT, 'public/fonts', `LICENSE-${licence}.txt`), 'utf8'),
      ).toContain('SIL OPEN FONT LICENSE');
    }
  });

  it('stills what moves by itself for a visitor who asked for reduced motion', () => {
    const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
    expect(reduced).toContain('animation: none');
    expect(reduced).toContain('transition: none');
  });
});
