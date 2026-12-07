/**
 * The page's own file, before the build fills it in: the agreed public
 * wording, the line for a browser without JavaScript, and nothing fetched
 * from another address.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { PHONE_QUERY, SIDEWAYS_QUERY } from '../../src/core/device-level.ts';
import {
  CURTAIN_AWAY_MARK,
  CURTAIN_CAP_MS,
  CURTAIN_FIRST_LINE,
  CURTAIN_GROUND_FADES_MS,
  CURTAIN_GROUND_WAITS_MS,
  CURTAIN_LIFT_MS,
  CURTAIN_NO_FLASH_MS,
  curtainCovers,
} from '../../src/core/curtain-words.ts';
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

  describe('the opening curtain', () => {
    const head = html.slice(0, html.indexOf('</head>'));
    const script = [...head.matchAll(/<script>(.*?)<\/script>/gs)][1]?.[1] ?? '';
    const body = html.slice(html.indexOf('<body>'));

    it('is put up by a script in the head, before anything of the page is painted, and by nothing else', () => {
      expect(script).toContain("root.classList.add('has-curtain')");
      expect(html.split('has-curtain')).toHaveLength(2);
      expect(body).not.toMatch(/<[^>]*class="[^"]*has-curtain/);
      expect(css).toMatch(/\.curtain \{\s*display: none;\s*\}/);
      expect(css).toContain('html.has-curtain::before');
      expect(css).toContain('.has-curtain .curtain {');
    });

    it('comes down by that script alone at its cap, and is not put up too close to it', () => {
      expect(script.replace(/\s+/g, ' ')).toContain(
        `setTimeout(() => root.classList.add('curtain-lifted'), ${String(CURTAIN_CAP_MS)} - at)`,
      );
      expect(script.replace(/\s+/g, ' ')).toContain(
        `at < ${String(CURTAIN_CAP_MS)} - ${String(CURTAIN_NO_FLASH_MS)}`,
      );
      expect(script).not.toMatch(/import|fetch|src=/);
    });

    it('fades at its cap by the style sheet alone, at the moment the rule names', () => {
      // Three parts, four animations, each begun at the one moment a script may bring forward.
      const cap = `var(--curtain-lifts, ${String(CURTAIN_CAP_MS)}ms)`;
      expect(css.split(cap)).toHaveLength(6);
      for (const name of ['curtain-fade', 'curtain-rise', 'curtain-gone']) {
        expect(css).toContain(`@keyframes ${name} {`);
      }
      // The lift lasts as long as the method page and the first-paint report say it does: the
      // ground waits, fades, and is gone at the end of its fade.
      expect(css).toContain(
        `curtain-fade ${String(CURTAIN_GROUND_FADES_MS)}ms ease-out calc(${cap} + ${String(CURTAIN_GROUND_WAITS_MS)}ms) forwards`,
      );
      expect(css).toContain(
        `curtain-gone 0s linear calc(${cap} + ${String(CURTAIN_LIFT_MS)}ms) forwards`,
      );
      expect(CURTAIN_LIFT_MS).toBe(500);
      // No transition is left to wait for a script's class.
      const lifted = /html\.curtain-lifted::before,\s*\.curtain-lifted \.curtain \{([^}]*)\}/.exec(
        css,
      )?.[1];
      expect(lifted?.trim()).toBe('pointer-events: none;');
      // The first script makes the animations count from the start of the visit, and brings
      // the moment forward for a visitor who scrolls or moves the focus before the page's
      // script has arrived.
      expect(script).toContain('if (each.startTime !== 0) each.startTime = 0;');
      expect(script).toContain(
        `parseFloat(root.style.getPropertyValue('--curtain-lifts')) || ${String(CURTAIN_CAP_MS)}`,
      );
      expect(script).toContain("addEventListener('scroll', used, { once: true, passive: true })");
      expect(script).toContain("addEventListener('focusin', used, { once: true })");
    });

    it('is not put up for a history entry that was left away from the top of the page', () => {
      expect(script).toContain(`!history.state?.${CURTAIN_AWAY_MARK} &&`);
    });

    it('draws its line in the system’s colours where colours are forced', () => {
      const forced = css.slice(css.indexOf('@media (forced-colors: active)'));
      expect(forced).toMatch(/\.curtain__track \{\s*background: GrayText;\s*\}/);
      expect(forced).toMatch(/\.curtain__fill \{\s*background: CanvasText;\s*\}/);
    });

    it('is put up at the addresses the rule names, and only there', () => {
      const hash = /\/(\^[^/]+)\/\.test\(location\.hash\)/.exec(script)?.[1] ?? '';
      const search = /!\/(.+?)\/\.test\(location\.search\)/.exec(script)?.[1] ?? '';
      expect(hash).not.toBe('');
      expect(search).not.toBe('');
      const inPage = (address: { search: string; hash: string }): boolean =>
        new RegExp(hash).test(address.hash) && !new RegExp(search).test(address.search);
      for (const address of [
        { search: '', hash: '' },
        { search: '?probe', hash: '' },
        { search: '?probe&picture=lighter', hash: '#' },
        { search: '?picture=still', hash: '#now' },
        { search: '?view=dashboard', hash: '' },
        { search: '?probe&view=dashboard', hash: '' },
        { search: '?view=dashboard&probe', hash: '' },
        { search: '?view=dashboards', hash: '' },
        { search: '', hash: '#whose' },
        { search: '', hash: '#how' },
        { search: '?probe', hash: '#overhead' },
        { search: '', hash: '#ask' },
        { search: '', hash: '#nowhere' },
      ]) {
        expect([address, inPage(address)]).toEqual([address, curtainCovers(address)]);
      }
    });

    it('carries the name, a progress line and its first words, and is the last thing of the page a screen reader comes to', () => {
      const curtain = /<div class="curtain" id="curtain">(.*?)\n {4}<\/div>/s.exec(body)?.[1] ?? '';
      expect(curtain).toContain('<div class="curtain__name"><!--WORDMARK--></div>');
      expect(curtain).toMatch(/<div class="curtain__track" aria-hidden="true">/);
      expect(curtain.replace(/\s+/g, ' ')).toContain(
        `<p class="curtain__words" id="curtain-words" role="status"> <span>${CURTAIN_FIRST_LINE}</span> </p>`,
      );
      expect(curtain).not.toMatch(/<a |<button|tabindex/);
      expect(body.indexOf('id="curtain"')).toBeGreaterThan(body.indexOf('</main>'));
      // The page under it is not hidden from a screen reader for the curtain's sake.
      expect(body).not.toMatch(/<main[^>]*(aria-hidden|inert)/);
    });

    it('is simply gone for a visitor who asked for reduced motion', () => {
      const reduced = css.slice(css.indexOf('@media (prefers-reduced-motion: reduce)'));
      const still =
        /([^{}]*)\{\s*animation-duration: 0s;\s*animation-delay: var\(--curtain-lifts, 4000ms\);\s*\}/.exec(
          reduced,
        )?.[1] ?? '';
      for (const part of ['html.has-curtain::before', '.has-curtain .curtain', '.curtain__in']) {
        expect(still).toContain(part);
      }
    });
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
