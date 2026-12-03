/**
 * What a device is shown, and how that is decided: one place, so the page,
 * the foot's words and the tests agree.
 *
 * Two separate things are decided.
 *
 * 1. The layout, by the style sheets and by `PHONE_QUERY`: a window at most
 *    `PHONE_MAX_WIDTH_PX` wide gets the phone layout.
 * 2. The picture, one of four levels (`PictureLevel`). No level removes an
 *    object: every object with a position is drawn at every moving level, so
 *    every count in every sentence means the same on every device. What gets
 *    lighter is how the picture is drawn, never what is in it.
 *
 * Nothing here reads the page: the facts are handed in, so every rule can be
 * tested without a browser. The user-agent string is never one of the facts.
 */

/** A window at most this wide gets the phone layout, in CSS pixels. */
export const PHONE_MAX_WIDTH_PX = 760;
export const PHONE_QUERY = `(max-width: ${String(PHONE_MAX_WIDTH_PX)}px)`;
/**
 * A phone held sideways: a touch device whose window is wider than tall and
 * at most this high. The story needs a taller window, so the page shows its
 * first screen alone with one line.
 */
export const SIDEWAYS_MAX_HEIGHT_PX = 500;
export const SIDEWAYS_QUERY = `(orientation: landscape) and (max-height: ${String(SIDEWAYS_MAX_HEIGHT_PX)}px) and (pointer: coarse)`;
/** The one line a phone held sideways adds. */
export const SIDEWAYS_LINE = 'Turn the phone upright for the rest.';

export type PictureLevel = 'full' | 'lighter' | 'lightest' | 'still';
export type MovingLevel = Exclude<PictureLevel, 'still'>;

/** What one level changes. */
export interface LevelSettings {
  /** Canvas pixels for each CSS pixel, at most. */
  readonly pixelRatio: number;
  /** Pieces in each trail of real past positions; 0 is no trails. */
  readonly trailSegments: number;
  /** How often the worker recomputes every position, in milliseconds. Between two answers each point moves on its own velocity. */
  readonly intervalMs: number;
  /** How often the dashboard's small sky dome is drawn, in milliseconds. */
  readonly domeMs: number;
  /** While the page runs at `SKIP_ABOVE_FPS` or more, the picture is drawn on every Nth animation frame. */
  readonly renderEvery: number;
}

export const LEVELS: Readonly<Record<MovingLevel, LevelSettings>> = {
  full: { pixelRatio: 2, trailSegments: 10, intervalMs: 1000, domeMs: 100, renderEvery: 1 },
  lighter: { pixelRatio: 1.5, trailSegments: 5, intervalMs: 2000, domeMs: 250, renderEvery: 1 },
  lightest: { pixelRatio: 1, trailSegments: 0, intervalMs: 2000, domeMs: 500, renderEvery: 2 },
};

/** The settings the page runs with at a level; a still picture keeps the full interval for its numbers. */
export function settingsOf(level: PictureLevel): LevelSettings {
  return level === 'still' ? LEVELS.full : LEVELS[level];
}

/** The declared target of the lighter picture, in pictures a second. */
export const TARGET_FPS = 30;
/** Below this, measured over two windows in a row, "lighter" steps down to "lightest". */
export const STEP_DOWN_FPS = 27;
export const STEP_WINDOW_MS = 3000;
export const STEP_DOWN_WINDOWS = 2;
/**
 * "lightest" leaves out frames only while the page itself runs at this rate
 * or more, so the pictures that are left are never fewer than about the
 * target. Below it every frame is drawn.
 */
export const SKIP_ABOVE_FPS = 56;
/** A frame this long or longer is a pause (a hidden tab), not a rate, in seconds. */
export const PAUSE_FRAME_S = 0.25;

/** Why a level was chosen. */
export type LevelReason =
  | { readonly kind: 'none' }
  | { readonly kind: 'asked' }
  | { readonly kind: 'no-webgl' }
  | { readonly kind: 'touch' }
  | { readonly kind: 'threads'; readonly threads: number }
  | { readonly kind: 'memory'; readonly memoryGb: number }
  | { readonly kind: 'measured'; readonly rate: number };

export interface LevelChoice {
  readonly level: PictureLevel;
  readonly reason: LevelReason;
}

/** What the page knows about the device when it starts. */
export interface DeviceFacts {
  /** The value of `?picture=` in the address, or null: a test forces a level with it. */
  readonly asked: string | null;
  /** True when the browser can draw with WebGL. */
  readonly webgl: boolean;
  /** True when the main pointer is a finger: the media query `(pointer: coarse)`. */
  readonly coarsePointer: boolean;
  /** Processor threads and gigabytes of memory as the browser reports them; 0 when it does not. */
  readonly threads: number;
  readonly memoryGb: number;
}

/** A device reporting at most this many threads, or this much memory, gets the lighter picture. */
export const WEAK_THREADS = 4;
export const WEAK_MEMORY_GB = 4;

const isLevel = (value: string | null): value is PictureLevel =>
  value === 'full' || value === 'lighter' || value === 'lightest' || value === 'still';

/**
 * The picture for this device. A still picture when the address asks for it
 * or the browser cannot draw; otherwise what the address asks for; otherwise
 * "lighter" on a touch device or a weak one, and "full" everywhere else.
 */
export function pickLevel(facts: DeviceFacts): LevelChoice {
  if (facts.asked === 'still') return { level: 'still', reason: { kind: 'asked' } };
  if (!facts.webgl) return { level: 'still', reason: { kind: 'no-webgl' } };
  if (isLevel(facts.asked)) return { level: facts.asked, reason: { kind: 'asked' } };
  if (facts.coarsePointer) return { level: 'lighter', reason: { kind: 'touch' } };
  if (facts.threads > 0 && facts.threads <= WEAK_THREADS) {
    return { level: 'lighter', reason: { kind: 'threads', threads: facts.threads } };
  }
  if (facts.memoryGb > 0 && facts.memoryGb <= WEAK_MEMORY_GB) {
    return { level: 'lighter', reason: { kind: 'memory', memoryGb: facts.memoryGb } };
  }
  return { level: 'full', reason: { kind: 'none' } };
}

/** The canvas's pixels for each CSS pixel: the screen's own, capped by the level. */
export function pixelRatioFor(level: PictureLevel, devicePixelRatio: number): number {
  const own = devicePixelRatio > 0 ? devicePixelRatio : 1;
  return Math.min(own, settingsOf(level).pixelRatio);
}

/**
 * True when this animation frame draws a picture. Only "lightest" leaves
 * frames out, and only while the page runs fast enough that what is left
 * still meets the target.
 */
export function drawsPicture(level: PictureLevel, frameRate: number, frameNumber: number): boolean {
  if (level === 'still') return false;
  const every = LEVELS[level].renderEvery;
  if (every <= 1 || frameRate < SKIP_ABOVE_FPS) return true;
  return frameNumber % every === 0;
}

/**
 * The page measuring its own pictures: counted over windows of
 * `STEP_WINDOW_MS`; after `STEP_DOWN_WINDOWS` windows in a row under
 * `STEP_DOWN_FPS` it says so, once per such run.
 */
export class PictureWatch {
  private startMs: number | null = null;
  private drawn = 0;
  private slow = 0;
  /** Pictures a second over the last whole window, or null before the first. */
  lastRate: number | null = null;

  /**
   * One animation frame. `drew` is whether a picture was drawn in it.
   * Returns true when the last windows were all too slow.
   */
  frame(tickMs: number, dtS: number, drew: boolean): boolean {
    if (this.startMs === null || dtS >= PAUSE_FRAME_S) {
      this.startMs = tickMs;
      this.drawn = 0;
      return false;
    }
    if (drew) this.drawn++;
    const elapsedMs = tickMs - this.startMs;
    if (elapsedMs < STEP_WINDOW_MS) return false;
    const rate = (this.drawn * 1000) / elapsedMs;
    this.lastRate = rate;
    this.slow = rate < STEP_DOWN_FPS ? this.slow + 1 : 0;
    this.startMs = tickMs;
    this.drawn = 0;
    return this.slow >= STEP_DOWN_WINDOWS;
  }
}

/** The level a slow measurement leads to: "lighter" steps down once; nothing else moves. */
export function steppedDown(choice: LevelChoice, rate: number): LevelChoice {
  if (choice.level !== 'lighter' || choice.reason.kind === 'asked') return choice;
  return { level: 'lightest', reason: { kind: 'measured', rate } };
}

/**
 * The room left for the Earth between the words above and whatever stands
 * below, on a phone: its centre's height and its diameter in CSS pixels.
 */
export const PORTRAIT_FIT = {
  /** The Earth's disc is at most this share of the window's width. */
  widthShare: 0.82,
  /** And at most this share of the free height: the shell of low orbits is about a fifth wider than the disc. */
  zoneShare: 0.76,
  /** CSS pixels kept clear above and below. */
  gapPx: 14,
  /** The room is never taken as less than this, in CSS pixels. */
  minZonePx: 80,
} as const;

export interface EarthPlace {
  readonly centreYPx: number;
  readonly diameterPx: number;
}

export function fitEarth(topPx: number, bottomPx: number, widthPx: number): EarthPlace {
  const top = topPx + PORTRAIT_FIT.gapPx;
  const bottom = Math.max(top + PORTRAIT_FIT.minZonePx, bottomPx - PORTRAIT_FIT.gapPx);
  return {
    centreYPx: Math.round((top + bottom) / 2),
    diameterPx: Math.round(
      Math.min(PORTRAIT_FIT.widthShare * widthPx, PORTRAIT_FIT.zoneShare * (bottom - top)),
    ),
  };
}

/** A place a share of the way from one to another. */
export function mixEarth(a: EarthPlace, b: EarthPlace, share: number): EarthPlace {
  return {
    centreYPx: a.centreYPx + (b.centreYPx - a.centreYPx) * share,
    diameterPx: a.diameterPx + (b.diameterPx - a.diameterPx) * share,
  };
}
