/**
 * The plan of "Ask the catalogue": how the stretch of scroll after the
 * dashboard hands the screen over, and how an answer's emphasis comes and
 * goes. Pure functions of their inputs, so every value can be tested without
 * a page.
 */
import { ASK_ANSWER } from '../scene/constants.ts';
import { smoothBetween, type ScrollSegment } from '../story/scroll-driver.ts';

/** The name of the stretch in the scroll driver. */
export const ASK_SEGMENT = 'ask';

/**
 * The hand-over from the dashboard, as shares of its stretch of scroll. It is
 * finished by `doneBy`, so a key press that lands in the second half finds
 * the section complete; with reduced motion it is one cut at `reducedCutAt`.
 * Inside the hand-over: the dashboard's words go first, the points change
 * their meaning next, and the section's words come last.
 */
export const ASK_HAND_OVER = {
  doneBy: 0.55,
  reducedCutAt: 0.3,
  dashboardOut: [0, 0.3],
  look: [0.1, 0.6],
  wordsIn: [0.6, 0.95],
} as const;

/** The stretch for the scroll driver: it follows the scroll, and the cut for reduced motion is made here. */
export function askSegment(startPx: number, lengthPx: number): ScrollSegment {
  return { name: ASK_SEGMENT, startPx, lengthPx: Math.max(1, lengthPx), reducedMotion: 'follow' };
}

export interface AskShares {
  /** How far the hand-over has gone, 0 to 1, in a straight line. */
  readonly hand: number;
  /** The same, eased: the camera's share of the way out to the whole Earth. */
  readonly camera: number;
  /**
   * How far the ring, its label, the trails and the window's air have gone, 0 to 1. They go with
   * the camera's way out, so they are still fading when the points have already changed meaning.
   */
  readonly leaves: number;
  /** How much of the dashboard's words is left, 1 to 0. */
  readonly dashboardKeeps: number;
  /** How far the points have taken the section's look, 0 to 1. */
  readonly look: number;
  /** How strongly the section's words are shown, 0 to 1, to two decimal places. */
  readonly show: number;
}

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** The hand-over at a share `scrolled` of its stretch, 0 to 1. */
export function askShares(scrolled: number, reducedMotion: boolean): AskShares {
  const hand = reducedMotion
    ? scrolled >= ASK_HAND_OVER.reducedCutAt
      ? 1
      : 0
    : clamp01(scrolled / ASK_HAND_OVER.doneBy);
  const between = (pair: readonly [number, number]): number =>
    smoothBetween(pair[0], pair[1], hand);
  return {
    hand,
    camera: smoothBetween(0, 1, hand),
    leaves: smoothBetween(0, 1, hand),
    dashboardKeeps: 1 - between(ASK_HAND_OVER.dashboardOut),
    look: between(ASK_HAND_OVER.look),
    show: Math.round(between(ASK_HAND_OVER.wordsIn) * 100) / 100,
  };
}

/** The emphasis as the picture takes it: the dust's strength and the arrival's pulse. */
export interface Emphasis {
  readonly dim: number;
  readonly pulse: number;
}

export const NO_EMPHASIS: Emphasis = { dim: 1, pulse: 0 };

/**
 * The emphasis one frame later. The dust goes towards `dimGoal` quickly but
 * not at once, and the pulse of an arrival falls away; with `instant` (a
 * visitor who asked for reduced motion) both are where they end at once.
 */
export function stepEmphasis(
  now: Emphasis,
  dimGoal: number,
  dtS: number,
  instant: boolean,
): Emphasis {
  const dt = Math.max(0, dtS);
  let pulse = instant ? 0 : now.pulse * Math.exp(-dt * ASK_ANSWER.pulseRate);
  if (pulse < ASK_ANSWER.pulseEnds) pulse = 0;
  let dim = instant
    ? dimGoal
    : now.dim + (dimGoal - now.dim) * (1 - Math.exp(-dt * ASK_ANSWER.dimRate));
  if (Math.abs(dimGoal - dim) < ASK_ANSWER.dimSnap) dim = dimGoal;
  return { dim, pulse };
}

/** The size an answer's points are drawn at: larger when they are few. */
export function litSizePx(litObjects: number): number {
  return litObjects > 0 && litObjects <= ASK_ANSWER.fewAtMost
    ? ASK_ANSWER.fewSizePx
    : ASK_ANSWER.sizePx;
}

/**
 * Which of an answer's objects the picture has: the indices of those placed
 * this second, and how many have an element set but no position.
 * `indexOf` gives an object's index by catalogue number, or -1 when the
 * orbit data does not hold it.
 */
export function litObjects(
  noradIds: readonly number[],
  indexOf: (noradId: number) => number,
  placed: Uint8Array | null,
): { readonly indices: number[]; readonly noPosition: number } {
  const indices: number[] = [];
  let noPosition = 0;
  for (const noradId of noradIds) {
    const index = indexOf(noradId);
    if (index < 0) continue;
    if (placed !== null && placed[index] === 1) indices.push(index);
    else noPosition++;
  }
  return { indices, noPosition };
}

/** The catalogue numbers of the objects that have an element set and no position this second. */
export function notDrawnNow(objectIds: Uint32Array, placed: Uint8Array | null): number[] {
  const out: number[] = [];
  if (placed === null) return out;
  for (let i = 0; i < objectIds.length; i++) {
    if (placed[i] !== 1) out.push(objectIds[i] ?? 0);
  }
  return out;
}
