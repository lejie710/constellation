/**
 * The opening curtain: a dark ground over the first screen with the name, a
 * thin progress line and one line of words, from the first paint until the
 * points are ready.
 *
 * The page's own file puts the curtain up, in its first script, and takes it
 * down after its cap; both work when this module never arrives. This module
 * does the rest: it writes the line and the progress as the page reports each
 * step, and lifts the curtain when the points are ready. It changes nothing of
 * the page underneath, which loads and speaks exactly as it does without a
 * curtain, to a screen reader too. That holds when the curtain itself fails:
 * whatever goes wrong in here takes the curtain down and goes no further.
 *
 * The curtain covers the first screen only. A visitor who scrolls away from
 * it, or moves the keyboard's focus into the page, has begun to use the page
 * and is shown it at once. The page's first script holds the same two rules
 * for the time before this module has arrived.
 *
 * The lift is the style sheet's own animations, which begin at the moment
 * named by one property, counted from the start of the visit: the cap unless
 * something lifts the curtain sooner (src/styles/page.css). To lift it is to
 * name an earlier moment.
 */
import {
  CURTAIN_AWAY_MARK,
  CURTAIN_BEGINS,
  CURTAIN_CAP_MS,
  CURTAIN_FULL_LINE_MS,
  curtainLeaves,
  curtainLine,
  curtainShare,
  curtainStep,
  type CurtainSteps,
} from '../core/curtain-words.ts';

/** The classes of the root element: the curtain is up, it is leaving or gone, and it left with no fade. */
const UP = 'has-curtain';
const LIFTED = 'curtain-lifted';
const CUT = 'curtain-cut';
/** The style sheet's name for the moment the lift begins, in milliseconds from the start of the visit. */
const LIFTS = '--curtain-lifts';

/** How the progress line moves to a new share, and how one line of words gives way to the next. */
const FILL_MS = 600;
const WORDS = {
  leaveMs: 200,
  arriveMs: 260,
  shift: '0.7em',
  ease: 'cubic-bezier(0.23, 1, 0.32, 1)',
};

export interface CurtainOptions {
  readonly reducedMotion: MediaQueryList;
}

export interface Curtain {
  /** The page reports what has changed of its first picture's steps. */
  step(change: Partial<CurtainSteps>): void;
  /** The page has nothing more to wait for: the curtain lifts now. */
  lift(): void;
}

const NO_CURTAIN: Curtain = { step: () => undefined, lift: () => undefined };

/**
 * Keeps the mark of a page that is away from its top in the page's history
 * entry, where a reload and a return find it before the first paint. It is
 * kept on every visit, with or without a curtain, and written only when it
 * changes.
 */
function rememberAway(): void {
  const entry = (): Record<string, unknown> => {
    const state: unknown = window.history.state;
    return typeof state === 'object' && state !== null ? (state as Record<string, unknown>) : {};
  };
  let marked = entry()[CURTAIN_AWAY_MARK] === true;
  const note = (): void => {
    const away = window.scrollY > 0;
    if (away === marked) return;
    marked = away;
    try {
      window.history.replaceState({ ...entry(), [CURTAIN_AWAY_MARK]: away }, '');
    } catch {
      // A browser that refuses the note shows the curtain again on a reload, and no worse.
    }
  };
  window.addEventListener('scroll', note, { passive: true });
  note();
}

/** The curtain this visit has, told of the page's steps; none where the page's own file put none up. */
function curtainOf(options: CurtainOptions): Curtain {
  const { reducedMotion } = options;
  const root = document.documentElement;
  const words = document.getElementById('curtain-words');
  const fill = document.getElementById('curtain-fill');
  const shownAtMs = Number(root.dataset.curtainAt);
  if (!root.classList.contains(UP) || words === null || fill === null) return NO_CURTAIN;

  let steps: CurtainSteps = CURTAIN_BEGINS;
  let said = words.textContent.trim();
  let leaving = false;
  const gone = (): boolean => leaving || root.classList.contains(LIFTED);
  /** The moment the lift begins as it stands: the cap, or a sooner one already named. */
  const liftsAtMs = (): number => {
    const named = Number.parseFloat(root.style.getPropertyValue(LIFTS));
    return Number.isNaN(named) ? CURTAIN_CAP_MS : named;
  };

  const leave = (waitMs = 0): void => {
    document.removeEventListener('scroll', away);
    document.removeEventListener('focusin', used);
    // The page's own file may have taken the curtain down already.
    if (gone()) return;
    leaving = true;
    const now = performance.now();
    if (curtainLeaves(now - shownAtMs, reducedMotion.matches) === 'cut') {
      root.classList.add(CUT);
    } else if (now + waitMs < liftsAtMs()) {
      // Never a later moment: a lift that has begun is not begun again.
      root.style.setProperty(LIFTS, `${String(Math.round(now + waitMs))}ms`);
    }
    root.classList.add(LIFTED);
  };
  /** The page is no longer at its first screen. */
  function away(): void {
    if (window.scrollY > 0) leave();
  }
  /** The keyboard's focus is in the page. */
  function used(): void {
    leave();
  }
  // On the document, so they are heard before the first script's own listeners on the window:
  // a curtain that is to be cut is then cut, and not faded.
  document.addEventListener('scroll', away, { passive: true });
  document.addEventListener('focusin', used);
  // Either may have happened before this module arrived.
  away();
  if (document.activeElement !== null && document.activeElement !== document.body) leave();

  /** New words: the line before them leaves upward as they come up, and is not said again. */
  const say = (text: string): void => {
    if (text === said) return;
    said = text;
    const still = reducedMotion.matches;
    for (const old of [...words.children]) {
      if (!(old instanceof HTMLElement) || old.getAttribute('aria-hidden') === 'true') continue;
      old.setAttribute('aria-hidden', 'true');
      if (still) {
        old.remove();
        continue;
      }
      old
        .animate(
          [
            { transform: 'none', opacity: 1 },
            { transform: `translateY(-${WORDS.shift})`, opacity: 0 },
          ],
          { duration: WORDS.leaveMs, easing: WORDS.ease, fill: 'forwards' },
        )
        .finished.then(
          () => {
            old.remove();
          },
          () => undefined,
        );
    }
    const line = document.createElement('span');
    line.textContent = text;
    words.appendChild(line);
    if (still) return;
    line.animate(
      [
        { transform: `translateY(${WORDS.shift})`, opacity: 0 },
        { transform: 'none', opacity: 1 },
      ],
      { duration: WORDS.arriveMs, easing: WORDS.ease },
    );
  };

  const fillTo = (share: number, ms: number): void => {
    fill.style.transitionDuration = `${String(reducedMotion.matches ? 0 : ms)}ms`;
    fill.style.transform = `scaleX(${String(share)})`;
  };

  const write = (): void => {
    if (gone()) return;
    if (!steps.live) {
      say(curtainLine(steps));
      fillTo(curtainShare(steps), FILL_MS);
      return;
    }
    // The points are ready. The line is seen full for a moment, then the curtain lifts; a
    // curtain that is to be cut is cut without that moment. The moment is part of the lift's
    // own timing in the style sheet and no timer here: the page is at its busiest just after
    // its first points, and a timer would be late by as long as that work takes.
    const full = curtainLeaves(performance.now() - shownAtMs, reducedMotion.matches) === 'lift';
    if (full) fillTo(1, CURTAIN_FULL_LINE_MS);
    leave(full ? CURTAIN_FULL_LINE_MS : 0);
  };
  write();

  return {
    step(change) {
      steps = curtainStep(steps, change);
      write();
    },
    lift() {
      leave();
    },
  };
}

export function mountCurtain(options: CurtainOptions): Curtain {
  const root = document.documentElement;
  /** A curtain that has failed is simply gone, with no fade. */
  const down = (): void => {
    root.classList.add(LIFTED, CUT);
  };
  // The page calls the curtain from within its own steps, so nothing may be thrown from here
  // into them: a page that draws its objects must not lose them to its curtain.
  try {
    rememberAway();
    const curtain = curtainOf(options);
    return {
      step(change) {
        try {
          curtain.step(change);
        } catch {
          down();
        }
      },
      lift() {
        try {
          curtain.lift();
        } catch {
          down();
        }
      },
    };
  } catch {
    down();
    return NO_CURTAIN;
  }
}
