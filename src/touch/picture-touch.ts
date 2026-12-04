/**
 * What a visitor can do to the picture, for any screen that hands it over:
 * pick an object with a click or a tap, drag the globe with a mouse or a pen,
 * step through the objects overhead with the arrow keys.
 *
 * One unit, used by the dashboard and by the questions' section, each with
 * its own camera. It owns the press (what is a click and what is a drag), the
 * object under the pointer, the picked object with its ring, its sentence and
 * its line, and the ways of letting go. The screen that hosts it owns its
 * camera: it is told when a drag begins, by how many pixels it moved and
 * whether the globe coasts, and it says what the way back does.
 *
 * Every rule here is a pure function elsewhere: which object a click means
 * and what a click is in `src/scene/picking.ts`, the sentence in
 * `src/core/dashboard-words.ts`. What is here is the wiring.
 */
import {
  pathLine,
  pathStays,
  pickedIdentity,
  pickedParts,
  type PickedFacts,
  type Shortcut,
  type Where,
} from '../core/dashboard-words.ts';
import { ecefToGeodetic, geodeticToEcef } from '../core/geodesy.ts';
import { placeAt, readPlaceGrid, type PlaceGrid } from '../core/places.ts';
import type { PlaceGridFile } from '../core/snapshot.ts';
import { MS_PER_MINUTE } from '../core/time.ts';
import { OBJECT_CLASSES, type Observer } from '../core/types.ts';
import type { FrameResponse, OrbitClient } from '../data/orbit-client.ts';
import { snapshotUrl } from '../data/snapshot-loader.ts';
import { SCENE_UNIT_KM } from '../scene/constants.ts';
import { RELEASE_SMOOTHING_RATE, type TurnRate } from '../scene/dashboard-view.ts';
import {
  canBePicked,
  coastsOnRelease,
  DRAG_STARTS_PX,
  isClick,
  nearestObject,
  onWordsGround,
  pickRadiusPx,
  stepOrder,
  steppedTo,
} from '../scene/picking.ts';
import {
  hiddenByEarth,
  projectPoint,
  type Projector,
  type ScreenPoint,
} from '../scene/projection.ts';

// ---- the settled values of what is drawn for a picked object

/** The picked object's line: its colour, its width in CSS pixels, how faint its far end is, and its pieces. */
export const PATH_LINE = { colour: '255, 231, 189', widthPx: 1.5, tail: 0.2, steps: 288 } as const;
/** The picked object's own point, drawn over the dust: colour and diameter in CSS pixels. */
export const PICKED_POINT = { colour: '#fff6e2', sizePx: 9.5 } as const;
/** The picked object's distance and place are written again this often, in milliseconds. */
export const FACTS_EVERY_MS = 250;
/** "Clear" ignores a press this soon after the pick: the tap that picked must not also clear. */
export const CLEAR_GUARD_MS = 400;
/** The order of the steps is kept while the keys are in use, and made again after this long without one. */
export const STEP_ORDER_KEPT_MS = 20_000;

/** The place grid, asked for once and shared by every screen that names the ground under an object. */
export interface PlaceLookup {
  /** `loading` until the grid has arrived or failed: a picked object's sentence waits for it. */
  readonly state: 'idle' | 'loading' | 'done';
  /** The grid, or `null` before it arrives and when it did not. */
  readonly grid: PlaceGrid | null;
  /** Asks for the grid if it has not been asked for; resolves when it has arrived or failed. */
  load(): Promise<void>;
}

let sharedLookup: PlaceLookup | null = null;

/** The one place lookup of the page. A failure is told to `problem`, once. */
export function placeLookup(problem: (what: string, error: unknown) => void): PlaceLookup {
  if (sharedLookup !== null) return sharedLookup;
  let state: PlaceLookup['state'] = 'idle';
  let grid: PlaceGrid | null = null;
  let asked: Promise<void> | null = null;
  sharedLookup = {
    get state() {
      return state;
    },
    get grid() {
      return grid;
    },
    load() {
      if (asked !== null) return asked;
      state = 'loading';
      asked = fetch(snapshotUrl('places'))
        .then(async (response) => {
          if (!response.ok) throw new Error(`places.json answered ${String(response.status)}`);
          grid = readPlaceGrid((await response.json()) as PlaceGridFile);
        })
        .catch((error: unknown) => {
          // Without the grid a picked object's place is given as latitude and longitude.
          problem('The place lookup did not arrive', error);
        })
        .finally(() => {
          state = 'done';
        });
      return asked;
    },
  };
  return sharedLookup;
}

/** The elements a picked object's words are written in; the host places them. */
export interface PickedWords {
  /** The block, hidden until every part of the sentence is written. */
  readonly box: HTMLElement;
  /** The sentence. */
  readonly line: HTMLElement;
  /** The small line that says what the line on the picture is. */
  readonly path: HTMLElement;
  /** The control that lets the object go. */
  readonly clear: HTMLButtonElement;
}

/** What a screen gives the unit, and what it is told. */
export interface PictureTouchHost {
  /** The screen's own block: the ring, the line and what is said aloud are put in it. */
  readonly container: HTMLElement;
  /** What is picture outright, as a selector: a press on it never falls on words. */
  readonly picture: string;
  /** What inside the block is never picture: its controls and its own small pictures. */
  readonly notPicture: string;
  /** The element the arrow keys are listened for on. */
  readonly keys: HTMLElement;
  readonly words: PickedWords;
  readonly orbit: OrbitClient;
  /** Catalogue number, name and period of each of the worker's objects, in the worker's order. */
  readonly objectIds: Uint32Array;
  readonly names: readonly string[];
  readonly periodMinutes: Float64Array | readonly number[];
  /** Class code and launch year of each object, in the worker's order. */
  readonly classCodes: Uint8Array;
  readonly launchYears: Uint16Array;
  readonly places: PlaceLookup;
  readonly reducedMotion: MediaQueryList;
  /** The place the sky is observed from now, and whether it is the page's own. */
  readonly observer: () => Observer;
  readonly where: () => Where;
  /**
   * True when Escape is taken before anything else on the page hears it: a screen with a
   * second thing Escape closes lets the picked object go first.
   */
  readonly escapeFirst: boolean;
  /** True when the keyboard's place goes to the picture after "Clear" was pressed with it. */
  readonly focusPictureAfterClear: boolean;
  /** A press on the picture has begun: a coasting globe stops. */
  pressed(): void;
  /** The press has become a drag. */
  dragBegan(): void;
  /** The pointer moved this far, in CSS pixels, while dragging. Returns the degrees the view turned. */
  dragged(
    dxPx: number,
    dyPx: number,
  ): { readonly latitudeDeg: number; readonly longitudeDeg: number };
  /** The drag has ended; `coast` is the rate the globe goes on turning at, or `null`. */
  dragEnded(coast: TurnRate | null): void;
  /** An object has been picked. `wasFollowing` is whether the one before it was followed. */
  picked(
    now: { index: number; shortcut: Shortcut | null; follow: boolean },
    wasFollowing: boolean,
  ): void;
  /** The picked object has been let go. `home` asks for a followed view to come home. */
  cleared(wasFollowing: boolean, home: boolean): void;
  /** The words have been written again; the host may set what its control reads. */
  written?(): void;
  /** Drawn on the overlay under the picked object's line, every frame. */
  underlay?(context: CanvasRenderingContext2D): void;
  readonly problem: (what: string, error: unknown) => void;
}

/** The picked object, as a test may read it. */
export interface PickedProbe {
  index: number;
  noradId: number;
  shortcut: number | null;
  following: boolean;
  facts: PickedFacts | null;
  periodMinutes: number;
  pathStartMs: number;
  pathPoints: number;
  ring: { x: number; y: number } | null;
}

/** The unit, as its screen drives it. */
export interface PictureTouch {
  /** The elements pinned to the picture; the host puts them in its block in the order it wants. */
  readonly overlay: HTMLCanvasElement;
  readonly ring: HTMLElement;
  readonly hoverRing: HTMLElement;
  readonly live: HTMLElement;
  /** A new answer of the worker. */
  frame(frame: FrameResponse): void;
  /** The picture can be touched, or cannot. Leaving lets go of what was picked. */
  setActive(active: boolean): void;
  /** The projection of this frame's picture and the instant its points are moved on to. */
  view(projector: Projector, drawnMs: number): void;
  /** Places the rings, writes the sentence and draws the line. */
  draw(tickMs: number): void;
  resize(width: number, height: number): void;
  pick(index: number, shortcut: Shortcut | null, follow: boolean): void;
  /** Lets the picked object go. `home` also brings a followed view home. */
  clear(home: boolean): void;
  /** The picked object is no longer followed by the camera. */
  unfollow(): void;
  /** An object's Earth-fixed position in kilometres, moved on as the picture moves its point. */
  readonly positionOf: (index: number) => [number, number, number] | null;
  /** Where the picture draws an object now, in CSS pixels. The result is reused: read it at once. */
  readonly screenOf: (index: number) => ScreenPoint;
  readonly active: boolean;
  readonly dragging: boolean;
  readonly pressing: boolean;
  /** The object a click at the pointer would pick, or -1. */
  readonly hover: number;
  readonly pickedIndex: number;
  readonly pickedShortcut: Shortcut | null;
  readonly following: boolean;
  /** Seconds from the worker's last answer to the instant the picture draws. */
  readonly drawnDtS: number;
  /** The picked object for a test, or `null`. */
  probe(): PickedProbe | null;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  made.className = className;
  return made;
};
const put = (target: Element, text: string): void => {
  if (target.textContent !== text) target.textContent = text;
};

export function mountPictureTouch(host: PictureTouchHost): PictureTouch {
  const { container, orbit, objectIds, names, periodMinutes, words, places } = host;

  const overlay = element('canvas', 'w-path');
  overlay.setAttribute('aria-hidden', 'true');
  const overlayContext = overlay.getContext('2d');
  const ring = element('i', 'w-ring');
  ring.append(element('b', ''));
  const hoverRing = element('i', 'w-hover');
  // Said once, when an object is picked; the sentence on screen changes by the second.
  const live = element('p', 'w-live');
  live.setAttribute('aria-live', 'polite');

  let active = false;
  let lastFrame: FrameResponse | null = null;
  let projector: Projector | null = null;
  let drawnDtS = 0;
  let width = 1;
  let height = 1;
  let picked: {
    index: number;
    shortcut: Shortcut | null;
    following: boolean;
    path: Float32Array | null;
    pathStartMs: number;
    stays: boolean;
    atMs: number;
    said: boolean;
    /** Why its last path could not be computed, kept until the worker's next answer says whether the object is still there. */
    pathFailure: unknown;
  } | null = null;
  let facts: PickedFacts | null = null;
  let factsAtMs = -Infinity;
  let ringAt: { x: number; y: number } | null = null;
  let hover = -1;
  let hoverAt: { x: number; y: number; type: string } | null = null;
  let press: {
    id: number;
    x: number;
    y: number;
    lastX: number;
    lastY: number;
    lastMs: number;
    atMs: number;
    type: string;
    travelledPx: number;
    drag: boolean;
    rate: TurnRate;
  } | null = null;
  let order: number[] = [];
  let orderAtMs = -Infinity;
  const point: ScreenPoint = { x: 0, y: 0, visible: false };

  // ---- where an object is now

  const positionOf = (index: number): [number, number, number] | null => {
    if (lastFrame === null || lastFrame.placed[index] !== 1) return null;
    const j = index * 3;
    const p = lastFrame.positionsEcefKm;
    const v = lastFrame.velocitiesEcefKmS;
    return [
      (p[j] ?? NaN) + (v[j] ?? 0) * drawnDtS,
      (p[j + 1] ?? NaN) + (v[j + 1] ?? 0) * drawnDtS,
      (p[j + 2] ?? NaN) + (v[j + 2] ?? 0) * drawnDtS,
    ];
  };
  const screenOf = (index: number): ScreenPoint => {
    const at = positionOf(index);
    if (at === null || projector === null) {
      point.x = NaN;
      point.y = NaN;
      point.visible = false;
      return point;
    }
    return projectPoint(
      projector,
      at[0] / SCENE_UNIT_KM,
      at[2] / SCENE_UNIT_KM,
      -at[1] / SCENE_UNIT_KM,
      point,
    );
  };

  // ---- the picked object

  const askPath = (): void => {
    const chosen = picked;
    if (chosen === null || lastFrame === null) return;
    const minutes = periodMinutes[chosen.index] ?? NaN;
    if (!(minutes > 0)) return;
    const startMs = lastFrame.timeMs;
    orbit
      .path(
        objectIds[chosen.index] ?? 0,
        startMs,
        (minutes * MS_PER_MINUTE) / 1000,
        PATH_LINE.steps,
      )
      .then((positions) => {
        if (picked !== chosen) return;
        chosen.path = positions;
        chosen.pathStartMs = startMs;
        chosen.stays = pathStays(positions);
        factsAtMs = -Infinity;
      })
      .catch((error: unknown) => {
        // A path asked for just before the orbit data changed fails when its object has left
        // the data. That is not a fault: the next answer lets the object go. So the failure
        // waits for that answer, and is told only if the object is still placed in it.
        if (picked === chosen) chosen.pathFailure = error;
      });
  };

  /** The facts of the picked object this instant, or `null` while something they need has not arrived. */
  const factsNow = (): PickedFacts | null => {
    if (picked === null || lastFrame === null || places.state !== 'done') return null;
    if (picked.path === null) return null;
    const at = positionOf(picked.index);
    if (at === null) return null;
    const observer = host.observer();
    const here = geodeticToEcef(observer.latitudeDeg, observer.longitudeDeg, observer.heightKm);
    const ground = ecefToGeodetic(at[0], at[1], at[2]);
    const identity = pickedIdentity(
      objectIds[picked.index] ?? 0,
      names[picked.index] ?? '',
      OBJECT_CLASSES[host.classCodes[picked.index] ?? -1] ?? null,
      picked.shortcut,
    );
    const grid = places.grid;
    return {
      name: identity.name,
      kind: identity.kind,
      launchYear: host.launchYears[picked.index] ?? 0,
      rangeKm: Math.hypot(at[0] - here.x, at[1] - here.y, at[2] - here.z),
      // The horizon rule is the worker's, decided in double precision at its last answer.
      above: lastFrame.above[picked.index] === 1,
      where: host.where(),
      place: grid === null ? null : placeAt(grid, ground.latitudeDeg, ground.longitudeDeg),
      groundLatitudeDeg: ground.latitudeDeg,
      groundLongitudeDeg: ground.longitudeDeg,
      stays: picked.stays,
    };
  };

  const writePicked = (): void => {
    if (picked === null) return;
    facts = factsNow();
    if (facts === null) return;
    const parts = pickedParts(facts);
    if (words.line.textContent !== parts.join('')) {
      words.line.textContent = '';
      const name = element('span', 't-name');
      name.textContent = parts[0];
      const range = element('span', 't-km');
      range.textContent = parts[2];
      words.line.append(name, parts[1], range, parts[3]);
    }
    put(words.path, pathLine(periodMinutes[picked.index] ?? NaN, picked.stays));
    host.written?.();
    // Only now, with every part written, is the sentence given to the reader.
    words.box.hidden = false;
    container.classList.add('has-pick');
    if (!picked.said) {
      picked.said = true;
      put(live, parts.join(''));
    }
  };

  const pick = (index: number, shortcut: Shortcut | null, follow: boolean): void => {
    if (lastFrame === null || !canBePicked(lastFrame.placed, index)) return;
    if (picked?.index === index && picked.shortcut === shortcut) return;
    const wasFollowing = picked?.following ?? false;
    picked = {
      index,
      shortcut,
      following: follow,
      path: null,
      pathStartMs: 0,
      stays: false,
      atMs: performance.now(),
      said: false,
      pathFailure: undefined,
    };
    facts = null;
    factsAtMs = -Infinity;
    ringAt = null;
    words.box.hidden = true;
    container.classList.remove('has-pick');
    ring.classList.remove('is-new');
    void ring.getBoundingClientRect();
    ring.classList.add('is-new');
    host.picked({ index, shortcut, follow }, wasFollowing);
    void places.load().then(() => {
      factsAtMs = -Infinity;
    });
    askPath();
  };

  const clear = (home: boolean): void => {
    const wasFollowing = picked?.following ?? false;
    picked = null;
    facts = null;
    ringAt = null;
    words.box.hidden = true;
    container.classList.remove('has-pick');
    ring.classList.remove('is-on');
    put(live, '');
    host.cleared(wasFollowing, home);
  };

  words.clear.addEventListener('click', () => {
    if (picked !== null && performance.now() - picked.atMs < CLEAR_GUARD_MS) return;
    const hadFocus = document.activeElement === words.clear;
    clear(true);
    // The control is gone: the keyboard's place goes to the picture, not to nowhere.
    if (hadFocus && host.focusPictureAfterClear) host.keys.focus({ preventScroll: true });
  });

  // ---- the picture under the pointer: a click picks, a drag with a mouse or a pen turns the globe

  const wordsRange = document.createRange();
  /** True when the point is on a line of words inside `within`, or within the ground each line keeps. */
  const onWords = (within: Element, x: number, y: number): boolean => {
    const walker = document.createTreeWalker(within, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
      if ((node.nodeValue ?? '').trim() === '') continue;
      wordsRange.selectNodeContents(node);
      for (const box of wordsRange.getClientRects()) {
        if (onWordsGround(box, x, y)) return true;
      }
    }
    return false;
  };

  /**
   * True when a press there is a press on the picture, not on a control or on words. A block
   * of words is wider and taller than its words: the empty part of it is picture too, so an
   * object seen there can be picked.
   */
  const onPicture = (target: EventTarget | null, x: number, y: number): boolean => {
    if (!(target instanceof Element)) return false;
    if (target.closest(host.picture) !== null) return true;
    if (!container.contains(target) || target.closest(host.notPicture) !== null) return false;
    return !onWords(target, x, y);
  };

  const search = (x: number, y: number, pointerType: string): number =>
    lastFrame === null || projector === null
      ? -1
      : nearestObject(
          projector,
          lastFrame.positionsEcefKm,
          lastFrame.velocitiesEcefKmS,
          drawnDtS,
          lastFrame.placed,
          x,
          y,
          pickRadiusPx(pointerType),
        );

  const setCursor = (cursor: string): void => {
    if (document.documentElement.dataset.cursor !== cursor) {
      if (cursor === '') delete document.documentElement.dataset.cursor;
      else document.documentElement.dataset.cursor = cursor;
    }
  };

  window.addEventListener('pointerdown', (event) => {
    if (!active || press !== null || !event.isPrimary) return;
    if (event.pointerType === 'mouse' && event.button !== 0) return;
    if (!onPicture(event.target, event.clientX, event.clientY)) return;
    press = {
      id: event.pointerId,
      x: event.clientX,
      y: event.clientY,
      lastX: event.clientX,
      lastY: event.clientY,
      lastMs: performance.now(),
      atMs: performance.now(),
      type: event.pointerType,
      travelledPx: 0,
      drag: false,
      rate: { latitudeDegS: 0, longitudeDegS: 0 },
    };
    host.pressed();
  });

  window.addEventListener('pointermove', (event) => {
    if (press === null || event.pointerId !== press.id) {
      // Under a mouse: which object a click would pick.
      hoverAt =
        active &&
        event.pointerType === 'mouse' &&
        onPicture(event.target, event.clientX, event.clientY)
          ? { x: event.clientX, y: event.clientY, type: event.pointerType }
          : null;
      return;
    }
    const far = Math.hypot(event.clientX - press.x, event.clientY - press.y);
    press.travelledPx = Math.max(press.travelledPx, far);
    const starts = press.type === 'pen' ? DRAG_STARTS_PX.pen : DRAG_STARTS_PX.mouse;
    // A finger never drags the globe: on a touch screen a drag scrolls the page.
    if (!press.drag && press.type !== 'touch' && far > starts) {
      press.drag = true;
      press.lastX = event.clientX;
      press.lastY = event.clientY;
      press.lastMs = performance.now();
      document.documentElement.classList.add('is-dragging');
      setCursor('grabbing');
      hoverAt = null;
      host.dragBegan();
      return;
    }
    if (!press.drag) return;
    const nowMs = performance.now();
    const dtS = Math.max(1, nowMs - press.lastMs) / 1000;
    const turn = host.dragged(event.clientX - press.lastX, event.clientY - press.lastY);
    press.lastX = event.clientX;
    press.lastY = event.clientY;
    press.lastMs = nowMs;
    const share = Math.min(1, dtS * RELEASE_SMOOTHING_RATE);
    press.rate = {
      latitudeDegS:
        press.rate.latitudeDegS + (turn.latitudeDeg / dtS - press.rate.latitudeDegS) * share,
      longitudeDegS:
        press.rate.longitudeDegS + (turn.longitudeDeg / dtS - press.rate.longitudeDegS) * share,
    };
  });

  const release = (event: PointerEvent, cancelled: boolean): void => {
    if (press === null || event.pointerId !== press.id) return;
    const ended = press;
    press = null;
    document.documentElement.classList.remove('is-dragging');
    if (ended.drag) {
      // Let go while still moving, the globe coasts a little; held still first, it stays.
      host.dragEnded(
        coastsOnRelease(performance.now() - ended.lastMs, cancelled, host.reducedMotion.matches)
          ? ended.rate
          : null,
      );
      return;
    }
    if (cancelled || !active) return;
    if (!isClick(ended.travelledPx, performance.now() - ended.atMs, ended.type)) return;
    const index = search(event.clientX, event.clientY, ended.type);
    if (index >= 0) pick(index, null, false);
    else if (picked !== null) clear(true);
  };
  window.addEventListener('pointerup', (event) => {
    release(event, false);
  });
  window.addEventListener('pointercancel', (event) => {
    release(event, true);
  });

  // ---- the keyboard

  const step = (direction: 1 | -1): void => {
    if (lastFrame === null || projector === null) return;
    const nowMs = performance.now();
    if (order.length === 0 || nowMs - orderAtMs > STEP_ORDER_KEPT_MS) {
      const above: { index: number; x: number; y: number; visible: boolean }[] = [];
      for (let i = 0; i < lastFrame.above.length; i++) {
        if (lastFrame.above[i] !== 1) continue;
        const at = screenOf(i);
        above.push({ index: i, x: at.x, y: at.y, visible: at.visible });
      }
      order = stepOrder(above);
    }
    orderAtMs = nowMs;
    const index = steppedTo(order, picked?.index ?? -1, direction);
    if (index >= 0) pick(index, null, false);
  };
  host.keys.addEventListener('keydown', (event) => {
    if (!active) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  window.addEventListener(
    'keydown',
    (event) => {
      if (event.key !== 'Escape' || !active || picked === null) return;
      clear(true);
      // The picked object goes first; whatever else Escape closes on this screen waits for the next.
      if (host.escapeFirst) event.stopPropagation();
    },
    host.escapeFirst,
  );

  // ---- what is drawn over the picture

  const place = (target: HTMLElement, x: number, y: number): void => {
    target.style.transform = `translate(${String(Math.round(x))}px, ${String(Math.round(y))}px)`;
  };

  const drawOverlay = (): void => {
    if (overlayContext === null || projector === null) return;
    const context = overlayContext;
    context.clearRect(0, 0, width, height);
    host.underlay?.(context);
    if (picked === null || facts === null) return;
    const camera = projector.cameraPosition;
    const path = picked.path;
    const at = positionOf(picked.index);
    if (path !== null && at !== null && !picked.stays) {
      const count = Math.floor(path.length / 3);
      context.lineWidth = PATH_LINE.widthPx;
      context.lineCap = 'round';
      let fromX = NaN;
      let fromY = NaN;
      let fromShown = false;
      for (let k = 0; k < count; k++) {
        // The line starts at the object itself, wherever it has got to since the path was computed.
        const x = (k === 0 ? at[0] : (path[k * 3] ?? NaN)) / SCENE_UNIT_KM;
        const y = (k === 0 ? at[2] : (path[k * 3 + 2] ?? NaN)) / SCENE_UNIT_KM;
        const z = -(k === 0 ? at[1] : (path[k * 3 + 1] ?? NaN)) / SCENE_UNIT_KM;
        projectPoint(projector, x, y, z, point);
        const shown =
          Number.isFinite(point.x) && Number.isFinite(point.y) && !hiddenByEarth(camera, x, y, z);
        if (k > 0 && shown && fromShown) {
          // Brightest at the object and fading along the path, which also shows the direction.
          const strength = 1 - (1 - PATH_LINE.tail) * (k / count);
          context.strokeStyle = `rgba(${PATH_LINE.colour}, ${strength.toFixed(3)})`;
          context.beginPath();
          context.moveTo(fromX, fromY);
          context.lineTo(point.x, point.y);
          context.stroke();
        }
        fromX = point.x;
        fromY = point.y;
        fromShown = shown;
      }
    }
    const here = screenOf(picked.index);
    if (here.visible) {
      const radius = PICKED_POINT.sizePx * 0.7;
      const glow = context.createRadialGradient(here.x, here.y, 0, here.x, here.y, radius);
      glow.addColorStop(0, PICKED_POINT.colour);
      glow.addColorStop(0.4, 'rgba(255, 246, 226, 0.8)');
      glow.addColorStop(1, 'rgba(255, 246, 226, 0)');
      context.fillStyle = glow;
      context.beginPath();
      context.arc(here.x, here.y, radius, 0, Math.PI * 2);
      context.fill();
    }
  };

  return {
    overlay,
    ring,
    hoverRing,
    live,

    frame(frame) {
      lastFrame = frame;
      if (picked === null) return;
      // The picked object has no position any more (it left the orbit data in use): it is let
      // go, as when the reader clears it, so no sentence stays that is no longer computed.
      if (!canBePicked(frame.placed, picked.index)) {
        clear(true);
        return;
      }
      if (picked.pathFailure !== undefined) {
        host.problem('The path of the picked object could not be computed', picked.pathFailure);
        picked.pathFailure = undefined;
      }
      askPath();
    },

    setActive(next) {
      if (next === active) return;
      active = next;
      if (active) return;
      // Leaving the screen lets go of what was picked.
      clear(true);
      press = null;
      hoverAt = null;
      hover = -1;
      hoverRing.classList.remove('is-on');
      document.documentElement.classList.remove('is-dragging');
      setCursor('');
    },

    view(nextProjector, drawnMs) {
      projector = nextProjector;
      drawnDtS = lastFrame === null ? 0 : (drawnMs - lastFrame.timeMs) / 1000;
    },

    draw(tickMs) {
      // Under the pointer: which object a click would pick.
      hover = hoverAt === null || press !== null ? -1 : search(hoverAt.x, hoverAt.y, hoverAt.type);
      const hovered = hover >= 0 && hover !== picked?.index ? screenOf(hover) : null;
      if (hovered?.visible === true) {
        place(hoverRing, hovered.x, hovered.y);
        hoverRing.classList.add('is-on');
      } else {
        hoverRing.classList.remove('is-on');
      }
      if (press?.drag !== true && active) setCursor(hover >= 0 ? 'pointer' : 'grab');

      // The picked object: its sentence, its ring and its line.
      ringAt = null;
      if (picked !== null) {
        if (tickMs - factsAtMs >= FACTS_EVERY_MS) {
          factsAtMs = tickMs;
          writePicked();
        }
        const at = screenOf(picked.index);
        if (at.visible && facts !== null) {
          place(ring, at.x, at.y);
          ring.classList.add('is-on');
          ringAt = { x: at.x, y: at.y };
        } else {
          ring.classList.remove('is-on');
        }
      }
      drawOverlay();
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      overlay.width = Math.round(width * ratio);
      overlay.height = Math.round(height * ratio);
      overlayContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
    },

    pick,
    clear,
    unfollow() {
      if (picked !== null) picked.following = false;
    },
    positionOf,
    screenOf,

    get active() {
      return active;
    },
    get dragging() {
      return press?.drag === true;
    },
    get pressing() {
      return press !== null;
    },
    get hover() {
      return hover;
    },
    get pickedIndex() {
      return picked?.index ?? -1;
    },
    get pickedShortcut() {
      return picked?.shortcut ?? null;
    },
    get following() {
      return picked?.following ?? false;
    },
    get drawnDtS() {
      return drawnDtS;
    },
    probe() {
      return picked === null
        ? null
        : {
            index: picked.index,
            noradId: objectIds[picked.index] ?? 0,
            shortcut: picked.shortcut?.noradId ?? null,
            following: picked.following,
            facts,
            periodMinutes: periodMinutes[picked.index] ?? NaN,
            pathStartMs: picked.pathStartMs,
            pathPoints: picked.path === null ? 0 : Math.floor(picked.path.length / 3),
            ring: ringAt,
          };
    },
  };
}
