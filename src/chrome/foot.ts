/**
 * The foot of the page: "How we know it is right" and "How these numbers are
 * counted".
 *
 * Loaded after the first picture. The proof lines are composed once, from
 * the figures a script wrote from the evidence files; the paragraphs are
 * composed again whenever a figure they state has changed. A paragraph is
 * written only when its text changed.
 */
import './foot.css';
import { altitudeBand } from '../core/altitude-bands.ts';
import {
  deviceLine,
  FOOT_HEADING,
  FOOT_ITEMS,
  footParagraphs,
  type AboveNow,
  type FootFacts,
  type FootKey,
  type QuestionsDatabase,
} from '../core/foot-words.ts';
import { PROOF_HEADING, PROOF_NOTE, proofLines, type ProofFigures } from '../core/proof-words.ts';
import figures from '../generated/proof.json';

/** The figures of the proof section and of the place grid, as the evidence gives them. */
export const PROOF_FIGURES: ProofFigures = figures as ProofFigures;

/**
 * The libraries the picture, the orbit model and the questions' database run on, as the credits
 * name them. The database's library is named from the start: the page ships it whether or not
 * the reader reaches the questions.
 */
export const PAGE_LIBRARIES = ['three.js', 'satellite.js', 'sql.js (SQLite)'] as const;

/** What the foot is told each time the page has counted. The grid, the database and the libraries are the foot's own. */
export type FootNow = Omit<FootFacts, 'grid' | 'database' | 'libraries'>;

export interface Foot {
  /** Writes every paragraph that changed. */
  write(now: FootNow): void;
  /** The database behind the questions, once it is built; null takes it away again. */
  setDatabase(database: QuestionsDatabase | null): void;
}

/** The objects above the observer by height, from one answer of the orbit worker. */
export function aboveNow(
  above: Uint8Array,
  altitudeKm: Float32Array,
  aboveCount: number,
): AboveNow {
  let low = 0;
  let belt = 0;
  for (let i = 0; i < above.length; i++) {
    if (above[i] !== 1) continue;
    const band = altitudeBand(altitudeKm[i] ?? Number.NaN);
    if (band === 'low') low++;
    else if (band === 'belt') belt++;
  }
  return { count: aboveCount, low, belt, other: aboveCount - low - belt };
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (className !== '') made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
};

/**
 * Builds the foot inside `container` and shows it. `onShown` is called once
 * the section takes room on the page, so the page can measure itself again.
 */
export function mountFoot(container: HTMLElement, onShown: () => void): Foot {
  const inner = element('div', 'foot__inner');

  // ---- how we know it is right
  const proof = element('div', 'proof');
  proof.id = 'proof';
  proof.setAttribute('role', 'region');
  proof.setAttribute('aria-labelledby', 'proof-title');
  const proofTitle = element('h2', 'foot__title', PROOF_HEADING);
  proofTitle.id = 'proof-title';
  const proofList = element('ol', 'proof__list');
  for (const line of proofLines(PROOF_FIGURES)) {
    const item = element('li', 'proof__item');
    if (line.miss) item.dataset.miss = 'true';
    item.append(element('h3', '', line.title), element('p', '', line.text));
    const links = element('div', 'proof__links');
    for (const link of line.links) {
      // Until the repository has a public address the file is named, not linked.
      if (link.url === null) {
        const named = element('span', 'proof__link proof__link--plain', `${link.words}: `);
        named.appendChild(element('code', '', link.path));
        links.appendChild(named);
      } else {
        const anchor = element('a', 'proof__link', link.words);
        anchor.href = link.url;
        links.appendChild(anchor);
      }
    }
    item.appendChild(links);
    proofList.appendChild(item);
  }
  proof.append(proofTitle, proofList, element('p', 'proof__note', PROOF_NOTE));

  // ---- how these numbers are counted
  const footTitle = element('h2', 'foot__title', FOOT_HEADING);
  footTitle.id = 'foot-title';
  const grid = element('div', 'foot__grid');
  const paragraphs = new Map<FootKey, HTMLParagraphElement>();
  for (const { key, title } of FOOT_ITEMS) {
    const item = element('div', 'foot__item');
    const paragraph = element('p', '');
    paragraph.dataset.f = key;
    item.append(element('h3', '', title), paragraph);
    grid.appendChild(item);
    paragraphs.set(key, paragraph);
  }
  const device = element('p', 'foot__device');
  device.id = 'foot-device';

  inner.append(proof, footTitle, grid, device);
  container.replaceChildren(inner);

  let database: QuestionsDatabase | null = null;
  let last: FootNow | null = null;
  let shown = false;

  const write = (now: FootNow): void => {
    last = now;
    const texts = footParagraphs({
      ...now,
      grid: PROOF_FIGURES.grid,
      database,
      libraries: PAGE_LIBRARIES,
    });
    for (const [key, paragraph] of paragraphs) {
      const text = texts[key];
      if (paragraph.textContent !== text) paragraph.textContent = text;
    }
    const line = deviceLine(now.hasPicture, now.now.drawn, now.intervalMs);
    if (device.textContent !== line) device.textContent = line;
    if (!shown) {
      shown = true;
      container.hidden = false;
      onShown();
    }
  };

  return {
    write,
    setDatabase(next) {
      database = next;
      if (last !== null) write(last);
    },
  };
}
