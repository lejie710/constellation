/**
 * The method page's text as HTML, written when the site is built
 * (`vite.config.ts`), so the page is complete without any script.
 *
 * Every sentence comes from `src/core`: the three subjects of "How we know
 * it is right" in full, the rules, what was measured, the evidence files and
 * the credits. This file only puts them into elements. It uses no browser
 * interface, so the build and the tests call it as it is.
 */
import { CREDITS_ANCHOR, METHOD_HEADING } from '../core/foot-words.ts';
import {
  libraryWords,
  measureWords,
  METHOD_SECTIONS,
  privacyWords,
  RULE_ITEMS,
  ruleParagraphs,
  snapshotNote,
  sourcesParagraph,
  sourceWords,
  typefaceWords,
  utcDay,
  type MethodFigures,
  type MethodSectionKey,
} from '../core/method-words.ts';
import { MIN_ELEVATION_DEG } from '../core/observer-geometry.ts';
import { PROOF_NOTE, proofLines, type ProofFigures } from '../core/proof-words.ts';
import { PUBLISHED_AT, repositoryFileUrl, type PublishedAt } from '../core/published.ts';
import type { SnapshotMeta } from '../core/snapshot.ts';
import { dayText } from '../core/story-words.ts';
import { TICKER_MIN_GAP_MS } from '../core/ticker.ts';
import { HORIZON_RING } from '../scene/constants.ts';

/** Everything the method page is written from. */
export interface MethodFacts {
  /** `src/generated/proof.json`. */
  readonly proof: ProofFigures;
  /** `src/generated/method.json`. */
  readonly method: MethodFigures;
  /** The counts of the snapshot's manifest, `data/snapshot/meta.json`. */
  readonly counts: SnapshotMeta['counts'];
}

/** The one line under the page's title. */
export const METHOD_LEAD =
  'Every rule the main page counts by, how each is checked, what was measured and on what, and where the data comes from.';

/** The label of the contents list, for a screen reader. */
export const CONTENTS_LABEL = 'On this page';

/** The words above the list of evidence files. */
export const EVIDENCE_LEAD =
  'Every result on this page has a file in the project’s repository, written by a script and never by hand, which holds the command that made it. These are all of them.';

/** Text as HTML text: the five characters that mean something in HTML are written as entities. */
export function escapeHtml(text: string): string {
  return text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

/** A file of the repository: its path in plain text, and a link once the repository has a public address. */
export function fileHtml(path: string, published: PublishedAt = PUBLISHED_AT): string {
  const url = repositoryFileUrl(path, published);
  const named = `<code>${escapeHtml(path)}</code>`;
  return url === null ? named : `<a href="${escapeHtml(url)}">${named}</a>`;
}

const section = (key: MethodSectionKey, inner: readonly string[]): string => {
  const title = METHOD_SECTIONS.find((each) => each.key === key)?.title ?? '';
  return [
    `<section class="part" id="${key}" aria-labelledby="${key}-title">`,
    `<h2 id="${key}-title">${escapeHtml(title)}</h2>`,
    ...inner,
    '</section>',
  ].join('\n');
};

const item = (id: string, title: string, inner: readonly string[], miss = false): string =>
  [
    `<div class="item" id="${id}"${miss ? ' data-miss="true"' : ''}>`,
    `<h3>${escapeHtml(title)}</h3>`,
    ...inner,
    '</div>',
  ].join('\n');

const paragraph = (text: string, className = ''): string =>
  `<p${className === '' ? '' : ` class="${className}"`}>${escapeHtml(text)}</p>`;

/** The contents list, the five parts and everything in them: the inside of the page's `main`. */
export function methodMain(facts: MethodFacts, published: PublishedAt = PUBLISHED_AT): string {
  const { proof, method, counts } = facts;
  const { snapshot } = method;
  const dataDay = utcDay(snapshot.elementsRetrievedUtc);
  const catalogueDay = dayText(snapshot.catalogueThroughDay);

  // ---- how we know it is right: the three subjects in full
  const right = proofLines(proof, published).map((line, index) =>
    item(
      `right-${['orbit', 'station', 'pipeline'][index] ?? String(index)}`,
      line.title,
      [
        paragraph(line.text),
        '<ul class="files">',
        ...line.links.map(
          (link) => `<li>${escapeHtml(link.words)}: ${fileHtml(link.path, published)}</li>`,
        ),
        '</ul>',
      ],
      line.miss,
    ),
  );

  // ---- the rules
  const rules = ruleParagraphs({
    counts,
    snapshot,
    catalogueDay,
    lastLaunchDay: dayText(snapshot.lastLaunchDay),
    dataDay,
    minElevationDeg: MIN_ELEVATION_DEG,
    ringAltitudeKm: HORIZON_RING.altitudeKm,
    tickerMinGapMs: TICKER_MIN_GAP_MS,
    grid: proof.grid,
    database: method.database,
  });

  // ---- what was measured
  const measured = measureWords(method).map((each) =>
    item(
      `measured-${each.key}`,
      each.title,
      [
        paragraph(each.text),
        ...(each.cases.length === 0
          ? []
          : [
              '<ul class="cases">',
              ...each.cases.map(
                (one) => `<li${one.miss ? ' data-miss="true"' : ''}>${escapeHtml(one.text)}</li>`,
              ),
              '</ul>',
            ]),
        paragraph(each.on, 'on'),
        paragraph(each.limits, 'on'),
        `<ul class="files"><li>Evidence: ${fileHtml(each.evidence, published)}</li></ul>`,
      ],
      each.miss,
    ),
  );

  // ---- sources, terms and credits
  const credits = [
    paragraph(sourcesParagraph(dataDay, catalogueDay)),
    '<dl class="terms">',
    ...method.sources.flatMap((source) => [
      `<dt>${escapeHtml(source.publisher)}</dt>`,
      `<dd>${escapeHtml(sourceWords(source))}</dd>`,
    ]),
    '<dt>Libraries</dt>',
    `<dd>${escapeHtml(method.libraries.map(libraryWords).join('; '))}. ${escapeHtml(
      'The questions’ database is SQLite, which sql.js carries; SQLite is in the public domain.',
    )}</dd>`,
    '<dt>Typefaces</dt>',
    `<dd>${escapeHtml(typefaceWords())}</dd>`,
    '<dt>What the site asks for</dt>',
    `<dd>${escapeHtml(privacyWords())}</dd>`,
    '<dt>The full record</dt>',
    `<dd>Every download with its address, time, size and SHA-256: ${fileHtml('data/raw/PROVENANCE.md', published)}. Every licence and copyright line: ${fileHtml('NOTICE.md', published)}.</dd>`,
    '</dl>',
  ];

  return [
    `<h1 id="top">${escapeHtml(METHOD_HEADING)}</h1>`,
    paragraph(METHOD_LEAD, 'lead'),
    `<nav class="contents" aria-label="${escapeHtml(CONTENTS_LABEL)}">`,
    '<ol>',
    ...METHOD_SECTIONS.map(
      (each) => `<li><a href="#${each.key}">${escapeHtml(each.title)}</a></li>`,
    ),
    '</ol>',
    '</nav>',
    section('right', [...right, paragraph(PROOF_NOTE, 'note')]),
    section('rules', [
      `<p class="note" id="snapshot-note">${escapeHtml(snapshotNote(dataDay, catalogueDay))}</p>`,
      ...RULE_ITEMS.map((rule) =>
        item(`rule-${rule.key}`, rule.title, [paragraph(rules[rule.key])]),
      ),
    ]),
    section('measured', measured),
    section('evidence', [
      paragraph(EVIDENCE_LEAD, 'note'),
      '<ul class="paths">',
      ...method.evidence.map((path) => `<li>${fileHtml(path, published)}</li>`),
      '</ul>',
    ]),
    section(CREDITS_ANCHOR, credits),
  ].join('\n');
}
