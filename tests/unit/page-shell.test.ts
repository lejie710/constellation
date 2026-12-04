/**
 * The page's own file, before the build fills it in: the agreed public
 * wording, the line for a browser without JavaScript, and nothing fetched
 * from another address.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHONE_QUERY, SIDEWAYS_QUERY } from '../../src/core/device-level.ts';
import { METHOD_HEADING, METHOD_PAGE } from '../../src/core/foot-words.ts';
import { WITHOUT_SCRIPT_LINE } from '../../src/core/stop-one-words.ts';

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

  it('shows a browser without JavaScript the first still picture and one sentence, with no number', () => {
    const without = /<noscript>(.*)<\/noscript>/s.exec(html)?.[1] ?? '';
    expect(without).toContain('srcset="/stills/port-now.jpg"');
    expect(without).toContain('src="/stills/desk-now.jpg"');
    expect(without).toContain('media="(max-aspect-ratio: 1/1)"');
    const words = (/<p\s[^>]*>(.*?)<\/p>/s.exec(without)?.[1] ?? '').replace(/\s+/g, ' ').trim();
    expect(words).toBe(WITHOUT_SCRIPT_LINE);
    expect(words).not.toMatch(/\d/);
    expect(html.split('<noscript>')).toHaveLength(2);
  });

  it('offers a browser without JavaScript the method page, which needs none, in that page’s own words', () => {
    const without = /<noscript>(.*)<\/noscript>/s.exec(html)?.[1] ?? '';
    const link = /<a id="without-script-method" href="([^"]*)"[^>]*>(.*?)<\/a\s*>/s.exec(without);
    expect(link?.[1]).toBe(METHOD_PAGE);
    expect((link?.[2] ?? '').replace(/\s+/g, ' ').trim()).toBe(METHOD_HEADING);
    expect(without.match(/<a /g)).toHaveLength(1);
  });

  it('lets a visitor zoom, and lays the page out to the edges of a phone', () => {
    const viewport = /<meta name="viewport" content="([^"]*)"/.exec(html)?.[1] ?? '';
    expect(viewport).toContain('width=device-width');
    expect(viewport).toContain('viewport-fit=cover');
    expect(viewport).not.toMatch(/user-scalable|maximum-scale/);
  });

  it('asks for the phone layout’s sheet only in a window it applies to', () => {
    const head = html.slice(0, html.indexOf('</head>'));
    const script = /<script>(.*?)<\/script>/s.exec(head)?.[1] ?? '';
    expect(head.replace(script, '')).not.toContain('phone.css');
    expect(script.replace(/\s+/g, ' ')).toContain(
      "if (matchMedia('(max-width:760px),(max-height:500px) and (pointer:coarse)').matches)",
    );
    expect(script).toContain('href="phone.css"');
    expect(PHONE_QUERY).toBe('(max-width: 760px)');
    expect(SIDEWAYS_QUERY).toContain('(max-height: 500px) and (pointer: coarse)');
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
