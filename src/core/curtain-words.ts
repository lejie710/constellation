/**
 * The opening curtain's words and rules: which visits begin under it, what
 * its one line says, how far its progress line has come, and how it leaves.
 *
 * The curtain is a dark ground over the first screen with the name, a thin
 * line and one line of words. It says only what the page knows: each step
 * here is something the page has been told has ended, never a guess at how
 * long the rest will take.
 */
import { roundedThousands } from './phrases.ts';

/**
 * The curtain is gone this long after the visit began, whatever has arrived
 * by then. The page's own file sets the same number in its first script,
 * which must work without this module.
 */
export const CURTAIN_CAP_MS = 4000;

/**
 * A curtain that has stood for less than this is taken away at once, with no
 * fade: its leaving would last longer than its stay, and that is a flash. For
 * the same reason it is not put up when less than this is left before the cap.
 */
export const CURTAIN_NO_FLASH_MS = 400;

/** The progress line is seen full for this long before the curtain lifts. */
export const CURTAIN_FULL_LINE_MS = 150;

/**
 * The lift, from the moment it begins: the name, the line and the words go
 * first, the dark ground waits this long for them and then fades for this
 * long. The style sheet sets the same two numbers (src/styles/page.css).
 */
export const CURTAIN_GROUND_WAITS_MS = 120;
export const CURTAIN_GROUND_FADES_MS = 380;

/** From the moment the lift begins to the moment the curtain is gone and the page is uncovered. */
export const CURTAIN_LIFT_MS = CURTAIN_GROUND_WAITS_MS + CURTAIN_GROUND_FADES_MS;

/**
 * The mark the page keeps in its history entry while it is away from its top.
 * A reload or a return brings the visitor back to where they were, which is
 * not the first screen, so no curtain is put up for an entry that carries it.
 * The page's first script reads the same name.
 */
export const CURTAIN_AWAY_MARK = 'curtainAway';

/** The line the curtain carries in the page itself, before any script has run. */
export const CURTAIN_FIRST_LINE = 'Fetching the picture of the Earth.';

/** What the page knows of its own first picture while the curtain is up. */
export interface CurtainSteps {
  /**
   * The small pictures of the Earth: still on their way, no longer waited for
   * (drawn, or not arrived and said so), or no part of this visit because no
   * moving picture is drawn.
   */
  readonly earth: 'waiting' | 'settled' | 'none';
  /** The file of orbit data has arrived. */
  readonly file: boolean;
  /** How many objects' orbit data the worker has read; null until it has. */
  readonly objects: number | null;
  /** Every object has been placed: the points are ready. */
  readonly live: boolean;
}

/** The steps as they stand when the page's script begins. */
export const CURTAIN_BEGINS: CurtainSteps = {
  earth: 'waiting',
  file: false,
  objects: null,
  live: false,
};

/**
 * The steps once the page has reported a change. A visit on which no moving
 * picture is drawn stays one: its pictures of the Earth are still fetched, for
 * nothing the curtain waits for, and a word about them adds no step.
 */
export function curtainStep(steps: CurtainSteps, change: Partial<CurtainSteps>): CurtainSteps {
  const next = { ...steps, ...change };
  return steps.earth === 'none' ? { ...next, earth: 'none' } : next;
}

/** What the curtain's one line is about. */
export type CurtainStage = 'earth' | 'data' | 'compute';

/**
 * The stage the line names: the computing once the orbit data has been read,
 * before that the picture of the Earth while it is waited for, and otherwise
 * the orbit data.
 */
export function curtainStage(steps: CurtainSteps): CurtainStage {
  if (steps.objects !== null) return 'compute';
  return steps.earth === 'waiting' ? 'earth' : 'data';
}

/**
 * The curtain's one line. The number of objects is the number the worker has
 * read, rounded as the page's public description rounds it.
 */
export function curtainLine(steps: CurtainSteps): string {
  const stage = curtainStage(steps);
  if (stage === 'earth') return CURTAIN_FIRST_LINE;
  if (stage === 'data' || steps.objects === null) return 'Reading the orbit data.';
  return `Computing where about ${roundedThousands(steps.objects)} objects are this second.`;
}

/**
 * How much of the progress line is filled: the share of the steps that have
 * ended. The steps are the page's script having arrived, which is true
 * whenever this is asked, the picture of the Earth where one is drawn, the
 * file of orbit data, its reading, and the computing.
 */
export function curtainShare(steps: CurtainSteps): number {
  const ended = [true, steps.file, steps.objects !== null, steps.live];
  if (steps.earth !== 'none') ended.push(steps.earth === 'settled');
  return ended.filter(Boolean).length / ended.length;
}

/**
 * Whether a visit begins at the first screen, which is the only place the
 * curtain covers: not at the dashboard's own address, and not at an address
 * that names another place of the page. The page's first script decides the
 * same from the same two parts of the address.
 */
export function curtainCovers(address: { search: string; hash: string }): boolean {
  if (new URLSearchParams(address.search).get('view') === 'dashboard') return false;
  return address.hash === '' || address.hash === '#' || address.hash === '#now';
}

/**
 * How the curtain leaves once it has stood for `shownForMs`: lifted with its
 * short fade, or cut, which is taken away at once. It is cut for a visitor
 * who asked for reduced motion, and when it has stood too briefly to be read.
 */
export function curtainLeaves(shownForMs: number, reducedMotion: boolean): 'lift' | 'cut' {
  return reducedMotion || shownForMs < CURTAIN_NO_FLASH_MS ? 'cut' : 'lift';
}
