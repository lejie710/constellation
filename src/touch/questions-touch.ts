/**
 * The questions' globe, handed to the visitor: the second screen that uses
 * the shared unit of `picture-touch.ts`, with its own camera.
 *
 * An answer lights objects on the far side of the Earth, so here the whole
 * Earth can be turned with a mouse or a pen and any object picked. The
 * section builds the elements (`src/ask/ask.ts`); this module holds the view:
 * how far the Earth is turned, the coasting after a release, and the way
 * back, as the pure functions of `src/scene/ask-view.ts`.
 */
import { backHomeWords, keysHint, type Where } from '../core/dashboard-words.ts';
import type { Observer } from '../core/types.ts';
import { elementFacts } from '../data/element-facts.ts';
import type { FrameResponse, OrbitClient } from '../data/orbit-client.ts';
import {
  ASK_HOME,
  askDegreesPerPixel,
  askHomed,
  askIsAway,
  askTurned,
  type AskTurn,
} from '../scene/ask-view.ts';
import type { CameraPose } from '../scene/camera-pose.ts';
import { ASK_VIEW } from '../scene/constants.ts';
import { coasted, dragTurn, type TurnRate } from '../scene/dashboard-view.ts';
import type { Projector } from '../scene/projection.ts';
import {
  mountPictureTouch,
  placeLookup,
  type PickedProbe,
  type PictureTouch,
} from './picture-touch.ts';

/** What is picture outright at the questions: the stage behind the words, and the keyboard's outline. */
const PICTURE = '#stage, .ask__keys';
/** What in the section is never picture: its controls. */
const NOT_PICTURE = 'button, a, canvas, input';

/** The elements the section built for its globe. */
export interface QuestionsTouchParts {
  /** The section's pinned block. */
  readonly container: HTMLElement;
  /** The keyboard's way into the picture, and the one line it shows. */
  readonly keys: HTMLElement;
  readonly hint: HTMLElement;
  /** The picked object's block, its sentence, its small line and its control. */
  readonly box: HTMLElement;
  readonly line: HTMLElement;
  readonly path: HTMLElement;
  readonly clear: HTMLButtonElement;
  /** The way back, and the element its words are written in. */
  readonly back: HTMLButtonElement;
  readonly backWords: HTMLElement;
  /** An object was picked or let go. */
  readonly changed: () => void;
}

/** What the section drives. */
export interface QuestionsPicture {
  /**
   * How strongly the section is shown, 0 to 1. Its globe can be touched while it is more than
   * half shown; leaving lets go of what was picked, and out of sight the view is home again.
   */
  setShown(show: number): void;
  /** True while an object is picked. */
  readonly picked: boolean;
}

export interface QuestionsTouchHost {
  readonly orbit: OrbitClient;
  readonly objectIds: Uint32Array;
  /** The columns of the element sets an orbit is computed from, as the first picture loaded them. */
  readonly elementOrbit: string;
  /** The other columns of the element sets, for the objects' names. */
  readonly elementOther: string;
  readonly classCodes: Uint8Array;
  readonly launchYears: Uint16Array;
  readonly reducedMotion: MediaQueryList;
  readonly observer: () => Observer;
  readonly where: () => Where;
  /** The picture has to be drawn again. */
  readonly changed: () => void;
  readonly problem: (what: string, error: unknown) => void;
}

/** What a test may read of the questions' globe. */
export interface QuestionsTouchProbe {
  /** True while the globe can be touched. */
  active: boolean;
  picked: PickedProbe | null;
  hover: number;
  turn: AskTurn;
  away: boolean;
  dragging: boolean;
  /** True while the Earth is turning home. */
  homing: boolean;
  /** Where the picture draws an object now, in CSS pixels. */
  screenOf(index: number): { x: number; y: number; visible: boolean };
  /** The place of a catalogue number in the worker's arrays, or -1. */
  indexOf(noradId: number): number;
}

/** The questions' globe, as the page drives it. */
export interface QuestionsTouch {
  readonly probe: QuestionsTouchProbe;
  /** Given to the section, which calls it once with the elements it built. */
  readonly attach: (parts: QuestionsTouchParts) => QuestionsPicture;
  /** A new answer of the worker. */
  frame(frame: FrameResponse): void;
  /** True while the section's block is pinned to the window: only then do the picture and the block agree. */
  setPinned(pinned: boolean): void;
  /** The turn of the Earth for this frame, after coasting and the way back. */
  turn(dtS: number): AskTurn;
  /** The questions' own camera this frame, before it is blended with any other. */
  shown(pose: CameraPose): void;
  /** Places what is pinned to the picture. `drawnMs` is the instant the picture's points are moved on to. */
  draw(projector: Projector, drawnMs: number, tickMs: number): void;
  resize(width: number, height: number): void;
}

export function mountQuestionsTouch(host: QuestionsTouchHost): QuestionsTouch {
  const { objectIds } = host;
  const { names, periodMinutes } = elementFacts(host.elementOrbit, host.elementOther, objectIds);
  const indexByNumber = new Map<number, number>();
  for (let i = 0; i < objectIds.length; i++) indexByNumber.set(objectIds[i] ?? 0, i);

  let touch: PictureTouch | null = null;
  let parts: QuestionsTouchParts | null = null;
  let turn: AskTurn = ASK_HOME;
  let coast: TurnRate | null = null;
  let homing = false;
  let pose: CameraPose | null = null;
  let lastFrame: FrameResponse | null = null;
  let show = 0;
  let pinned = true;
  let width = 1;
  let height = 1;

  const probe: QuestionsTouchProbe = {
    active: false,
    picked: null,
    hover: -1,
    turn,
    away: false,
    dragging: false,
    homing: false,
    screenOf: (index) => {
      const at = touch?.screenOf(index);
      return at === undefined
        ? { x: NaN, y: NaN, visible: false }
        : { x: at.x, y: at.y, visible: at.visible };
    },
    indexOf: (noradId) => indexByNumber.get(noradId) ?? -1,
  };

  const activate = (): void => {
    const active = show > 0.5 && pinned;
    touch?.setActive(active);
    probe.active = active;
    if (!active) {
      coast = null;
      host.changed();
    }
    // Out of sight the Earth is at its own place again, so the section is found as it was left.
    if (show === 0) {
      turn = ASK_HOME;
      homing = false;
      probe.turn = turn;
      probe.away = false;
      probe.homing = false;
    }
  };

  return {
    probe,

    attach(given) {
      parts = given;
      const made = mountPictureTouch({
        container: given.container,
        picture: PICTURE,
        notPicture: NOT_PICTURE,
        keys: given.keys,
        words: { box: given.box, line: given.line, path: given.path, clear: given.clear },
        orbit: host.orbit,
        objectIds,
        names,
        periodMinutes,
        classCodes: host.classCodes,
        launchYears: host.launchYears,
        places: placeLookup(host.problem),
        reducedMotion: host.reducedMotion,
        observer: host.observer,
        where: host.where,
        // An answer may be open too: Escape lets the picked object go first.
        escapeFirst: true,
        focusPictureAfterClear: true,
        pressed: () => {
          coast = null;
        },
        dragBegan: () => {
          homing = false;
        },
        dragged: (dxPx, dyPx) => {
          if (pose === null) return { latitudeDeg: 0, longitudeDeg: 0 };
          const observer = host.observer();
          const by = dragTurn(
            dxPx,
            dyPx,
            askDegreesPerPixel(pose, height),
            observer.latitudeDeg + ASK_VIEW.latitudeDeg + turn.latitudeDeg,
          );
          turn = askTurned(turn, by.latitudeDeg, by.longitudeDeg, observer.latitudeDeg);
          host.changed();
          return by;
        },
        dragEnded: (rate) => {
          if (rate !== null) coast = rate;
        },
        picked: () => {
          given.changed();
          host.changed();
        },
        cleared: () => {
          probe.picked = null;
          given.changed();
          host.changed();
        },
        problem: host.problem,
      });
      touch = made;
      // Under the words, like the dashboard's: the ring and the line never cover a sentence.
      given.container.prepend(made.overlay, made.hoverRing, made.ring);
      given.container.append(made.live);
      made.resize(width, height);
      if (lastFrame !== null) made.frame(lastFrame);
      given.back.addEventListener('click', () => {
        coast = null;
        homing = true;
        // The button is about to go: the keyboard's place returns to the picture it came from.
        if (document.activeElement === given.back) given.keys.focus({ preventScroll: true });
        host.changed();
      });
      activate();
      return {
        setShown(next) {
          if (next === show) return;
          show = next;
          activate();
        },
        get picked() {
          return made.pickedIndex >= 0;
        },
      };
    },

    frame(frame) {
      lastFrame = frame;
      touch?.frame(frame);
    },

    setPinned(next) {
      if (next === pinned) return;
      pinned = next;
      activate();
    },

    turn(dtS) {
      const observer = host.observer();
      if (coast !== null && touch?.pressing !== true) {
        turn = askTurned(
          turn,
          coast.latitudeDegS * dtS,
          coast.longitudeDegS * dtS,
          observer.latitudeDeg,
        );
        coast = coasted(coast, dtS);
      }
      if (homing) {
        turn = askHomed(turn, dtS, host.reducedMotion.matches);
        if (turn === ASK_HOME) homing = false;
      }
      probe.turn = turn;
      probe.homing = homing;
      probe.away = askIsAway(turn);
      probe.dragging = touch?.dragging === true;
      return turn;
    },

    shown(next) {
      pose = next;
    },

    draw(projector, drawnMs, tickMs) {
      if (touch === null || parts === null) return;
      touch.view(projector, drawnMs);
      // The way back is offered only while the globe can be touched and is not already on its way.
      parts.back.hidden = !(touch.active && askIsAway(turn) && !homing);
      if (show === 0 && touch.pickedIndex < 0) return;
      const where = host.where();
      const hint = keysHint(where);
      if (parts.hint.textContent !== hint) parts.hint.textContent = hint;
      const backWords = backHomeWords(where);
      if (parts.backWords.textContent !== backWords) parts.backWords.textContent = backWords;
      touch.draw(tickMs);
      probe.hover = touch.hover;
      probe.picked = touch.probe();
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      touch?.resize(width, height);
    },
  };
}
