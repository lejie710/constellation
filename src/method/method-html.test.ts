import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { CREDITS_ANCHOR, METHOD_HEADING } from '../core/foot-words.ts';
import { METHOD_SECTIONS, RULE_ITEMS, type MethodFigures } from '../core/method-words.ts';
import type { ProofFigures } from '../core/proof-words.ts';
import type { PublishedAt } from '../core/published.ts';
import type { SnapshotMeta } from '../core/snapshot.ts';
import { escapeHtml, fileHtml, methodMain, type MethodFacts } from './method-html.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));
const FACTS: MethodFacts = {
  proof: readJson('src/generated/proof.json') as ProofFigures,
  method: readJson('src/generated/method.json') as MethodFigures,
  counts: (readJson('data/snapshot/meta.json') as SnapshotMeta).counts,
};
const NOWHERE: PublishedAt = { siteUrl: null, repositoryFilesUrl: null };
const SOMEWHERE: PublishedAt = {
  siteUrl: 'https://site.example/',
  repositoryFilesUrl: 'https://files.example/main/',
};

describe('text as HTML', () => {
  it('writes the characters that mean something in HTML as entities', () => {
    expect(escapeHtml(`a < b & "c" > 'd'`)).toBe('a &lt; b &amp; &quot;c&quot; &gt; &#39;d&#39;');
    expect(escapeHtml('What “above” means, 10°')).toBe('What “above” means, 10°');
  });
});

describe('a file of the repository', () => {
  it('is its path in plain text while the repository has no public address', () => {
    expect(fileHtml('evidence/station/summary.md', NOWHERE)).toBe(
      '<code>evidence/station/summary.md</code>',
    );
  });

  it('is a link under the one base address once that is set', () => {
    expect(fileHtml('evidence/station/summary.md', SOMEWHERE)).toBe(
      '<a href="https://files.example/main/evidence/station/summary.md"><code>evidence/station/summary.md</code></a>',
    );
  });
});

describe('the method page’s text', () => {
  const html = methodMain(FACTS, NOWHERE);

  it('begins with the title and a list of the five parts, each leading to a part that is there', () => {
    expect(html.startsWith(`<h1 id="top">${METHOD_HEADING}</h1>`)).toBe(true);
    for (const part of METHOD_SECTIONS) {
      expect(html).toContain(`<li><a href="#${part.key}">${part.title}</a></li>`);
      expect(html.split(`<section class="part" id="${part.key}"`)).toHaveLength(2);
      expect(html).toContain(`<h2 id="${part.key}-title">${part.title}</h2>`);
    }
    expect(METHOD_SECTIONS.some((part) => part.key === CREDITS_ANCHOR)).toBe(true);
  });

  it('has the three subjects of the proof, every rule and the four measurements, each once', () => {
    for (const id of [
      'right-orbit',
      'right-station',
      'right-pipeline',
      ...RULE_ITEMS.map((rule) => `rule-${rule.key}`),
      'measured-frames-desk',
      'measured-frames-phone',
      'measured-paint-desk',
      'measured-paint-phone',
    ]) {
      expect(html.split(` id="${id}"`), id).toHaveLength(2);
    }
    for (const rule of RULE_ITEMS) expect(html).toContain(`<h3>${escapeHtml(rule.title)}</h3>`);
  });

  it('lists every evidence file once, in order', () => {
    const paths = /<ul class="paths">(.*?)<\/ul>/s.exec(html)?.[1] ?? '';
    const listed = [...paths.matchAll(/<code>([^<]+)<\/code>/g)].map((match) => match[1]);
    expect(listed).toEqual([...FACTS.method.evidence]);
    expect(listed.length).toBeGreaterThan(20);
  });

  it('marks a result that is a miss, and only those', () => {
    const marked = (html.match(/data-miss="true"/g) ?? []).length;
    // On the evidence as it stands: the orbit model's one case, and the cases under a limit.
    expect(html).toContain('<div class="item" id="right-orbit" data-miss="true">');
    expect(marked).toBeGreaterThan(1);
    expect(html).not.toContain('<div class="item" id="right-pipeline" data-miss="true">');
  });

  it('carries no script, no address of another site and no figure that went missing', () => {
    expect(html).not.toMatch(/<script|javascript:|onclick/i);
    expect(html).not.toMatch(/(?:href|src)="(?:[a-z]+:)?\/\//i);
    expect(html).not.toMatch(/undefined|NaN|\[object/);
    expect(html).not.toContain('<a href="http');
  });

  it('names files without links while the repository has no address, and links them once it has', () => {
    expect(html).not.toMatch(/<a [^>]*><code>/);
    const linked = methodMain(FACTS, SOMEWHERE);
    expect(linked).toContain(
      '<a href="https://files.example/main/evidence/orbit-model/cases.md"><code>evidence/orbit-model/cases.md</code></a>',
    );
    expect(linked).toContain(
      '<a href="https://files.example/main/NOTICE.md"><code>NOTICE.md</code></a>',
    );
    expect(linked).not.toMatch(/(?<!<a href="[^"]*">)<code>evidence\//);
  });

  it('never calls a station a working satellite', () => {
    expect(html).not.toMatch(/station[^.<]*working satellite/i);
  });
});
