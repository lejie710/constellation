/**
 * The foot of the main page: "How we know it is right" in three short lines,
 * one link to the method page, a short credit, and what this device is
 * showing.
 *
 * Loaded after the first picture. The three lines are composed once, from
 * the figures a script wrote from the evidence files; the credit and the
 * device's line are written again only when their text changed.
 */
import './foot.css';
import {
  creditLine,
  CREDITS_ANCHOR,
  CREDITS_LINK_WORDS,
  deviceLine,
  METHOD_HEADING,
  METHOD_PAGE,
  type DeviceShown,
} from '../core/foot-words.ts';
import { PROOF_HEADING, proofSummary, type ProofFigures } from '../core/proof-words.ts';
import figures from '../generated/proof.json';

/** The figures of the three lines, as the evidence gives them. */
export const PROOF_FIGURES: ProofFigures = figures as ProofFigures;

/** What the foot is told each time the page has counted. */
export interface FootNow {
  /** The day the orbit data in use was downloaded, as a written date. */
  readonly dataDay: string;
  /** Objects with a position this second. */
  readonly drawn: number;
  /** How often the positions are computed, in milliseconds. */
  readonly intervalMs: number;
  /** What this device is shown: the level of the picture and why. */
  readonly device: DeviceShown;
}

export interface Foot {
  /** Writes the credit and the device's line where they changed. */
  write(now: FootNow): void;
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

  // ---- how we know it is right: a figure and one sentence for each declared measure
  const title = element('h2', 'foot__title', PROOF_HEADING);
  title.id = 'foot-title';
  const list = element('ol', 'proof');
  list.id = 'proof';
  for (const line of proofSummary(PROOF_FIGURES)) {
    const item = element('li', 'proof__line');
    item.dataset.proof = line.key;
    if (line.miss) item.dataset.miss = 'true';
    // One sentence in two parts: a reader, by eye or by ear, takes it as one.
    const sentence = element('p', '');
    sentence.append(
      element('b', 'proof__figure', line.figure),
      ' ',
      element('span', 'proof__words', line.sentence),
    );
    item.appendChild(sentence);
    list.appendChild(item);
  }

  // ---- the one link to everything else
  const more = element('p', 'foot__more');
  const link = element('a', '', METHOD_HEADING);
  link.id = 'method-link';
  link.href = METHOD_PAGE;
  more.appendChild(link);

  // ---- the short credit, and what this device is showing
  const credit = element('p', 'foot__credit');
  credit.id = 'foot-credit';
  const creditWords = element('span', '');
  const credits = element('a', '', CREDITS_LINK_WORDS);
  credits.href = `${METHOD_PAGE}#${CREDITS_ANCHOR}`;
  credit.append(creditWords, ' ', credits);
  const device = element('p', 'foot__device');
  device.id = 'foot-device';

  inner.append(title, list, more, credit, device);
  container.replaceChildren(inner);

  let shown = false;
  return {
    write(now) {
      const words = creditLine(now.dataDay);
      if (creditWords.textContent !== words) creditWords.textContent = words;
      const line = deviceLine(now.device, now.drawn, now.intervalMs);
      if (device.textContent !== line) device.textContent = line;
      if (!shown) {
        shown = true;
        container.hidden = false;
        onShown();
      }
    },
  };
}
