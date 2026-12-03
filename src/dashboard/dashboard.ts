/**
 * The dashboard: the first screen's window again, handed to the visitor.
 *
 * Six quiet notes round the picture (the count, the sky looking up, rises
 * and sets, the space station, the nearest object, what is overhead), one
 * location control, four named shortcuts, and what the visitor can do to the
 * picture: pick an object, drag the globe with a mouse or a pen, step
 * through the objects overhead with the keyboard.
 *
 * This module is loaded after the first picture and builds its own part of
 * the page, so that nothing of it is paid for before the first points. Every
 * sentence is composed in `src/core`; the camera and the picking are pure
 * functions in `src/scene`. What is here is the wiring: elements, events and
 * the order things happen in.
 */
import './dashboard.css';
import { nearestCity, parseCitiesCsv, type City, type NearestCity } from '../core/cities.ts';
import {
  aboveWhom,
  headingWhere,
  backHomeWords,
  bothCountsLine,
  CLEAR_WORD,
  countOverhead,
  crossingWords,
  DOME_CAPTION,
  keysHint,
  LOCATION_WORDS,
  MORE_BELOW,
  nearestIndex,
  nearestParts,
  observerLabel,
  OVERHEAD_HEADING,
  overheadLabel,
  pathLine,
  pathStays,
  pickedParts,
  SEE_THE_STORY,
  SHORTCUTS,
  pickedIdentity,
  SHORTCUTS_LEAD,
  skyDomePoint,
  STATION_NORAD_ID,
  stationWords,
  TICKER_WAITING,
  type Overhead,
  type PickedFacts,
  type Shortcut,
  type StationPass,
  type Where,
} from '../core/dashboard-words.ts';
import { ecefToGeodetic, geodeticToEcef } from '../core/geodesy.ts';
import { DEFAULT_OBSERVER, isValidObserver, MIN_ELEVATION_DEG } from '../core/observer-geometry.ts';
import { formatCount } from '../core/phrases.ts';
import { placeAt, readPlaceGrid, type PlaceGrid } from '../core/places.ts';
import type { PlaceGridFile } from '../core/snapshot.ts';
import { formatClock, PENANG_UTC_OFFSET_HOURS } from '../core/stop-one-words.ts';
import { crossingsBetween, Ticker, TICKER_MAX_STEP_MS, type Crossing } from '../core/ticker.ts';
import { MS_PER_MINUTE } from '../core/time.ts';
import { OBJECT_CLASSES, type Observer } from '../core/types.ts';
import { elementFacts } from '../data/element-facts.ts';
import type { FrameResponse, OrbitClient } from '../data/orbit-client.ts';
import { snapshotUrl } from '../data/snapshot-loader.ts';
import { type CameraPose } from '../scene/camera-pose.ts';
import { SCENE_UNIT_KM } from '../scene/constants.ts';
import {
  coasted,
  dashboardPose,
  degreesPerPixel,
  DRAG_FOLLOW_RATE,
  dragTurn,
  GLIDE_RATE,
  glided,
  HOME_VIEW,
  isAway,
  RELEASE_SMOOTHING_RATE,
  releasedFollow,
  turned,
  type TurnRate,
  type ViewState,
} from '../scene/dashboard-view.ts';
import { isClick, DRAG_STARTS_PX, nearestObject, pickRadiusPx } from '../scene/picking.ts';
import {
  hiddenByEarth,
  projectPoint,
  type Projector,
  type ScreenPoint,
} from '../scene/projection.ts';

// ---- the settled values of the dashboard's own drawing

/** The picked object's line: its colour, its width in CSS pixels, how faint its far end is, and its pieces. */
const PATH_LINE = { colour: '255, 231, 189', widthPx: 1.5, tail: 0.2, steps: 288 } as const;
/** The picked object's own point, drawn over the dust: colour and diameter in CSS pixels. */
const PICKED_POINT = { colour: '#fff6e2', sizePx: 9.5 } as const;
/**
 * The nearest object, and the station while it is above the rule, are drawn larger and paler
 * over their own points: diameter in CSS pixels, the pale core and the halo round it.
 */
const MARKED_POINT = {
  sizePx: 8.5,
  core: 'rgba(255, 246, 226, 1)',
  halo: 'rgba(255, 246, 226, 0.32)',
} as const;
/** While an object is picked every other point steps back to this share of its strength. */
const DIM_OTHERS = 0.6;
/** The picked object's distance and place are written again this often, in milliseconds. */
const FACTS_EVERY_MS = 250;
/** "Clear" ignores a press this soon after the pick: the tap that picked must not also clear. */
const CLEAR_GUARD_MS = 400;
/** What in the dashboard is never picture: its controls, its own small pictures and the strip. */
const NOT_PICTURE = 'button, a, canvas, input, .w-kinds__strip';
/** The ground a line of words keeps round itself, in pixels: a press there is on the words. */
const WORDS_GROUND = { sidePx: 3, upDownPx: 5 } as const;
/** The keyboard steps through the objects in rows of this many CSS pixels, left to right, top to bottom. */
const STEP_ROW_PX = 56;
/** The order of the steps is kept while the keys are in use, and made again after this long without one. */
const STEP_ORDER_KEPT_MS = 20_000;
/** The sky dome: how often it is drawn, its margin, and the sizes of its marks, in CSS pixels. */
const DOME = {
  everyMs: 100,
  everyReducedMs: 1000,
  padPx: 13,
  flashMs: 2600,
  nearestRingPx: 4.5,
  stationRingPx: 3,
} as const;
/** The leader stops this far short of the object, at the ring round it, in CSS pixels. */
const LEADER_RING_PX = 9;
/** The browser is given this long to answer with a location, in milliseconds. */
const LOCATION_TIMEOUT_MS = 20_000;

/** What the page gives the dashboard. */
export interface DashboardHost {
  /** The pinned block the dashboard builds itself in. */
  readonly container: HTMLElement;
  readonly orbit: OrbitClient;
  /** Catalogue number of each of the worker's objects. */
  readonly objectIds: Uint32Array;
  /** The element sets written column by column, as the first picture loaded them. */
  readonly elementColumns: string;
  /** Class code, story group and launch year of each object, in the worker's order. */
  readonly classCodes: Uint8Array;
  readonly groups: Uint8Array;
  readonly launchYears: Uint16Array;
  readonly reducedMotion: MediaQueryList;
  /** True when the page was opened on the dashboard, with the story skipped. */
  readonly direct: boolean;
  /**
   * Changes the place the sky is observed from, everywhere: the worker, the
   * picture, the first screen's sentence. `label` is what the mark on the
   * picture reads, `above` the word that follows "above" in a sentence, and
   * `utcOffsetHours` the observer's own time of day as hours from UTC.
   */
  setObserver(observer: Observer, label: string, above: string, utcOffsetHours: number): void;
  /** The element the data's credit is written in; the direct address adds its link there. */
  readonly credit: HTMLElement;
  /** Every point's strength, 1 at rest. */
  setDim(share: number): void;
  problem(what: string, error: unknown): void;
}

/** What a test may read of the dashboard. */
export interface DashboardProbe {
  /** True once every number of the dashboard is written and it is shown. */
  ready: boolean;
  /** True while the dashboard is the screen at rest: only then can the picture be touched. */
  active: boolean;
  where: Where;
  observer: Observer;
  location: 'idle' | 'asking' | 'mine' | 'denied' | 'failed';
  /** The answer the notes were last written from. */
  timeMs: number;
  above: number;
  /** The visitor's count and the page's own place at the same second; `null` at home. */
  both: { timeMs: number; visitor: number; home: number; city: string; cityKm: number } | null;
  nearest: { index: number; noradId: number; name: string; rangeKm: number } | null;
  overhead: Overhead | null;
  station: { pass: StationPass; line: string } | null;
  ticker: { noradId: number; type: string; timeMs: number; words: string }[];
  crossings: number;
  picked: {
    index: number;
    noradId: number;
    shortcut: number | null;
    following: boolean;
    facts: PickedFacts | null;
    periodMinutes: number;
    pathStartMs: number;
    pathPoints: number;
    ring: { x: number; y: number } | null;
  } | null;
  hover: number;
  view: ViewState;
  away: boolean;
  dragging: boolean;
  /** True while the camera is still on its way to the view the dashboard wants. */
  gliding: boolean;
  /** Where the picture draws an object now, in CSS pixels. */
  screenOf(index: number): { x: number; y: number; visible: boolean };
  /** The place of a catalogue number in the worker's arrays, or -1. */
  indexOf(noradId: number): number;
  placesLoaded: boolean;
  citiesLoaded: boolean;
}

/** The dashboard, as the page drives it. */
export interface Dashboard {
  readonly probe: DashboardProbe;
  /** A new answer of the worker, for the present observer. */
  frame(frame: FrameResponse): void;
  /**
   * The camera the dashboard wants this frame. `atRest` is true while the
   * dashboard is the screen at rest; away from it the view is home.
   */
  pose(dtS: number, aspect: number, atRest: boolean): CameraPose;
  /** Places everything pinned to the picture. `drawnMs` is the instant the picture's points are moved on to. */
  draw(projector: Projector, drawnMs: number, tickMs: number, show: number): void;
  /** The dashboard is on its way into view: its own data is asked for now. */
  reached(): void;
  /** The right edge of the notes in the left margin, in CSS pixels: the ring's label keeps clear of it. */
  readonly notesEndPx: number;
  resize(width: number, height: number): void;
}

const element = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
};
const put = (target: Element, text: string): void => {
  if (target.textContent !== text) target.textContent = text;
};

export function mountDashboard(host: DashboardHost): Dashboard {
  const { container, orbit, objectIds } = host;
  const { names, periodMinutes } = elementFacts(host.elementColumns, objectIds);
  const indexByNumber = new Map<number, number>();
  for (let i = 0; i < objectIds.length; i++) indexByNumber.set(objectIds[i] ?? 0, i);
  const indexOf = (noradId: number): number => indexByNumber.get(noradId) ?? -1;
  const stationIndex = indexOf(STATION_NORAD_ID);

  // ---- the elements
  container.classList.add('d-window');
  // Until the dashboard is the screen at rest its controls cannot be reached: a reader who
  // presses Tab on the first screen is not taken to buttons that are not shown.
  container.inert = true;
  const leader = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  leader.setAttribute('class', 'w-leader');
  leader.setAttribute('aria-hidden', 'true');
  const leaderLine = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
  leaderLine.setAttribute('class', 'w-leader__line');
  const leaderRing = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
  leaderRing.setAttribute('class', 'w-leader__ring');
  leaderRing.setAttribute('r', String(LEADER_RING_PX));
  leader.append(leaderLine, leaderRing);

  const overlay = element('canvas', 'w-path');
  overlay.setAttribute('aria-hidden', 'true');
  const overlayContext = overlay.getContext('2d');
  const ring = element('i', 'w-ring');
  ring.append(element('b', ''));
  const hoverRing = element('i', 'w-hover');
  const pinStation = element('p', 'w-pin w-pin--station', 'the space station');
  pinStation.setAttribute('aria-hidden', 'true');

  const left = element('div', 'w-left');
  const head = element('section', 'w-head');
  const sentence = element('h2', 'w-sentence');
  sentence.id = 'w-sentence';
  head.setAttribute('aria-labelledby', sentence.id);
  const elCount = element('span', 'w-n');
  const elWhere = element('span', '');
  sentence.append('Right now, ', elCount, ' objects are above ', elWhere, '.');
  const elBoth = element('p', 'w-small');
  const loc = element('p', 'w-loc');
  const locButton = element('button', 'w-btn w-btn--loc');
  locButton.type = 'button';
  const locMark = element('i', '');
  locMark.setAttribute('aria-hidden', 'true');
  const locWords = element('span', '', LOCATION_WORDS.use);
  locButton.append(locMark, locWords);
  const locNote = element('span', 'w-locnote', LOCATION_WORDS.promise);
  locNote.setAttribute('role', 'status');
  loc.append(locButton, locNote);
  head.append(sentence, elBoth, loc);

  const go = element('p', 'w-go');
  go.append(element('span', 'w-go__lead', SHORTCUTS_LEAD));
  const shortcutButtons = new Map<number, HTMLButtonElement>();
  for (const shortcut of SHORTCUTS) {
    const index = indexOf(shortcut.noradId);
    if (index < 0) continue;
    const button = element('button', 'w-btn w-go__btn');
    button.type = 'button';
    button.setAttribute('aria-pressed', 'false');
    button.title = `${names[index] ?? ''} in the catalogue`;
    button.append(element('span', '', shortcut.plainName ?? names[index] ?? ''));
    button.addEventListener('click', () => {
      goTo(shortcut);
    });
    shortcutButtons.set(shortcut.noradId, button);
    go.append(button);
  }

  const notes = element('section', 'w-notes');
  notes.setAttribute('aria-label', 'The nearest object and the space station');
  const noteNearest = element('div', 'w-note w-note--nearest');
  const nearLine = element('p', 'w-line');
  noteNearest.append(nearLine);
  const noteStation = element('div', 'w-note w-note--station');
  const stationLine = element('p', 'w-line');
  const stationCaveat = element('p', 'w-read');
  noteStation.append(stationLine, stationCaveat);
  notes.append(noteNearest, noteStation);

  const pickBox = element('section', 'w-pick');
  pickBox.setAttribute('aria-label', 'The object you picked');
  pickBox.hidden = true;
  const pickLine = element('p', 'w-pick__line');
  const pickPathRow = element('p', 'w-read w-pick__path');
  const pickPath = element('span', '');
  const clearButton = element('button', 'w-btn w-link', CLEAR_WORD);
  clearButton.type = 'button';
  pickPathRow.append(pickPath, ' ', clearButton);
  pickBox.append(pickLine, pickPathRow);
  left.append(head, go, notes, pickBox);

  const keys = element('div', 'w-keys');
  keys.tabIndex = 0;
  keys.setAttribute('role', 'group');
  keys.setAttribute('aria-label', 'The picture');
  const keysHintElement = element('span', 'w-keys__hint');
  keys.append(keysHintElement);

  const foot = element('div', 'w-foot');
  const domeFigure = element('figure', 'w-dome');
  const dome = element('canvas', 'w-dome__canvas');
  dome.setAttribute('role', 'img');
  dome.setAttribute(
    'aria-label',
    'The sky seen looking up: the drawn objects that are above the horizon',
  );
  domeFigure.append(dome);
  const tickerSection = element('section', 'w-ticker');
  tickerSection.setAttribute('aria-label', `Objects crossing ${String(MIN_ELEVATION_DEG)} degrees`);
  const tickerList = element('ol', 'w-ticker__list');
  tickerSection.append(element('p', 'w-read', DOME_CAPTION), tickerList);
  const kinds = element('section', 'w-kinds');
  kinds.setAttribute('aria-label', 'What the objects overhead are');
  const kindStrip = element('div', 'w-kinds__strip');
  kindStrip.setAttribute('aria-hidden', 'true');
  const kindList = element('ul', 'w-kinds__list');
  kinds.append(element('p', 'w-read', OVERHEAD_HEADING), kindStrip, kindList);
  foot.append(domeFigure, tickerSection, kinds);

  const more = element('p', 'w-more', MORE_BELOW);
  const moreLine = element('span', 'w-more__line');
  moreLine.setAttribute('aria-hidden', 'true');
  more.append(moreLine);

  // Said once, when an object is picked; the sentence on screen changes by the second.
  const live = element('p', 'w-live');
  live.setAttribute('aria-live', 'polite');
  const back = element('button', 'w-back');
  back.type = 'button';
  back.hidden = true;
  const backMark = element('i', '');
  backMark.setAttribute('aria-hidden', 'true');
  const backWords = element('span', '');
  back.append(backMark, backWords);

  container.append(
    leader,
    overlay,
    hoverRing,
    ring,
    pinStation,
    left,
    keys,
    foot,
    more,
    live,
    back,
  );

  // ---- state
  let where: Where = 'home';
  let observer: Observer = DEFAULT_OBSERVER;
  let location: DashboardProbe['location'] = 'idle';
  let lastFrame: FrameResponse | null = null;
  let previousFrame: FrameResponse | null = null;
  /** True from a change of observer until the first answer for the new one. */
  let settling = false;
  let active = false;
  let shownShare = 0;
  let width = 1;
  let height = 1;
  let view: ViewState = HOME_VIEW;
  let shownPose: CameraPose | null = null;
  let coast: TurnRate | null = null;
  let nearest = -1;
  let stationAbove = false;
  let stationPass: StationPass = { state: 'searching' };
  let stationSearching = false;
  let overheadKey = '';
  const ticker = new Ticker();
  const flashes: { azimuthDeg: number; type: string; atMs: number }[] = [];
  let cities: City[] | null = null;
  let grid: PlaceGrid | null = null;
  /** `loading` until the grid has arrived or failed: a picked object's sentence waits for it. */
  let gridState: 'idle' | 'loading' | 'done' = 'idle';
  let city: NearestCity | null = null;
  let picked: {
    index: number;
    shortcut: Shortcut | null;
    following: boolean;
    path: Float32Array | null;
    pathStartMs: number;
    stays: boolean;
    atMs: number;
    said: boolean;
  } | null = null;
  let facts: PickedFacts | null = null;
  let factsAtMs = -Infinity;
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
  let projector: Projector | null = null;
  let drawnDtS = 0;
  let stepOrder: number[] = [];
  let stepOrderAtMs = -Infinity;
  const point: ScreenPoint = { x: 0, y: 0, visible: false };

  const probe: DashboardProbe = {
    ready: false,
    active: false,
    where,
    observer,
    location,
    timeMs: 0,
    above: 0,
    both: null,
    nearest: null,
    overhead: null,
    station: null,
    ticker: [],
    crossings: 0,
    picked: null,
    hover: -1,
    view,
    away: false,
    dragging: false,
    gliding: false,
    screenOf: (index) => {
      const at = screenOf(index);
      return { x: at.x, y: at.y, visible: at.visible };
    },
    indexOf,
    placesLoaded: false,
    citiesLoaded: false,
  };

  // ---- where an object is now

  /** An object's Earth-fixed position in kilometres, moved on as the picture moves its point. */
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

  // ---- the notes

  /** The observer's own time of day: Penang's at home, and a visitor's as their browser has it. */
  const utcOffsetHours = (): number =>
    where === 'home' ? PENANG_UTC_OFFSET_HOURS : -new Date().getTimezoneOffset() / 60;

  const writeOverhead = (frame: FrameResponse): void => {
    const overhead = countOverhead(frame.above, host.classCodes, host.groups);
    probe.overhead = overhead;
    const key = `${overhead.strip.map((piece) => `${piece.key}${String(piece.count)}`).join('|')}`;
    if (key === overheadKey) return;
    overheadKey = key;
    kindStrip.textContent = '';
    for (const piece of overhead.strip) {
      const part = element('i', '');
      part.dataset.kind = piece.key;
      part.style.flex = `${String(piece.count)} 1 0`;
      kindStrip.append(part);
    }
    kindList.textContent = '';
    for (const entry of overhead.kinds) {
      const label = overheadLabel(entry, overhead.starlink);
      const item = element('li', '');
      item.dataset.kind = entry.kind;
      item.append(element('span', '', label.words), ' ', element('b', '', label.count));
      if (label.of !== '') {
        const of = element('span', 'w-kinds__of');
        const [count, ...rest] = label.of.split(' ');
        of.append(', ', element('b', '', count ?? ''), ` ${rest.join(' ')}`);
        item.append(of);
      }
      kindList.append(item);
    }
  };

  const writeNearest = (frame: FrameResponse): void => {
    const index = nearestIndex(frame.rangeKm, frame.placed);
    if (index < 0) return;
    const rangeKm = frame.rangeKm[index] ?? NaN;
    const parts = nearestParts(names[index] ?? '', rangeKm);
    if (nearLine.textContent !== parts.join('')) {
      nearLine.textContent = '';
      nearLine.append(
        parts[0],
        element('span', 'w-name', parts[1]),
        parts[2],
        element('span', 'w-km', parts[3]),
      );
    }
    if (index !== nearest) {
      nearest = index;
      // The leader is drawn again from the note to the new object.
      leader.classList.remove('is-new');
      void leader.getBoundingClientRect();
      leader.classList.add('is-new');
    }
    probe.nearest = { index, noradId: objectIds[index] ?? 0, name: names[index] ?? '', rangeKm };
  };

  const searchStation = (fromMs: number): void => {
    if (stationSearching) return;
    if (stationIndex < 0) {
      stationPass = { state: 'unavailable' };
      return;
    }
    stationSearching = true;
    const asked = observer;
    orbit
      .pass(STATION_NORAD_ID, fromMs)
      .then((result) => {
        // An answer for a place the visitor has since left says nothing about this sky.
        if (asked !== observer) return;
        stationPass = result.found
          ? { state: 'pass', riseMs: result.pass.riseMs, setMs: result.pass.setMs }
          : result.reason === 'none_within_horizon'
            ? { state: 'none', searchedFromMs: fromMs, searchedUntilMs: result.searchedUntilMs }
            : { state: 'unavailable' };
      })
      .catch((error: unknown) => {
        host.problem('The next pass of the space station could not be found', error);
        stationPass = { state: 'unavailable' };
      })
      .finally(() => {
        stationSearching = false;
        if (asked !== observer) searchStation(Date.now());
        else writeStation(Date.now());
      });
  };

  const writeStation = (nowMs: number): void => {
    const words = stationWords(stationPass, nowMs, MIN_ELEVATION_DEG);
    put(stationLine, words.line);
    put(stationCaveat, words.caveat);
    probe.station = { pass: stationPass, line: words.line };
    if (words.stale) {
      stationPass = { state: 'searching' };
      searchStation(nowMs);
    }
  };

  const writeTicker = (latest: Crossing | null): void => {
    probe.crossings = ticker.occurred;
    if (latest === null && tickerList.childElementCount > 0) return;
    tickerList.textContent = '';
    probe.ticker = [];
    if (ticker.shown.length === 0) {
      tickerList.append(element('li', 'w-tick w-tick--wait', TICKER_WAITING));
      return;
    }
    ticker.shown.forEach((crossing, at) => {
      const item = element('li', at === 0 && latest !== null ? 'w-tick is-new' : 'w-tick');
      item.dataset.t = crossing.type;
      const time = element('time', '', formatClock(crossing.timeMs, utcOffsetHours()));
      time.dateTime = new Date(crossing.timeMs).toISOString();
      const mark = element('i', '');
      mark.setAttribute('aria-hidden', 'true');
      const words = crossingWords(crossing.type, crossing.azimuthDeg);
      item.append(
        time,
        mark,
        element('span', 'w-tick__name', names[crossing.index] ?? ''),
        element('span', 'w-tick__dir', words),
      );
      tickerList.append(item);
      probe.ticker.push({
        noradId: objectIds[crossing.index] ?? 0,
        type: crossing.type,
        timeMs: crossing.timeMs,
        words,
      });
    });
    if (latest !== null) {
      flashes.push({ azimuthDeg: latest.azimuthDeg, type: latest.type, atMs: performance.now() });
    }
  };

  /** The page's own place at the same second as a visitor's answer, from the worker. */
  const countHome = (frame: FrameResponse): void => {
    const visitor = observer;
    orbit.setObserver(DEFAULT_OBSERVER);
    const home = orbit.frame(frame.timeMs);
    orbit.setObserver(visitor);
    home
      .then((answer) => {
        if (observer !== visitor || where !== 'visitor') return;
        put(
          elBoth,
          bothCountsLine(
            frame.aboveCount,
            city === null ? null : { name: city.city.name, distanceKm: city.distanceKm },
            answer.aboveCount,
          ),
        );
        probe.both = {
          timeMs: frame.timeMs,
          visitor: frame.aboveCount,
          home: answer.aboveCount,
          city: city?.city.name ?? '',
          cityKm: city?.distanceKm ?? NaN,
        };
      })
      .catch((error: unknown) => {
        host.problem(`The count above ${aboveWhom('home')} could not be computed`, error);
      });
  };

  const writeLocation = (): void => {
    put(elWhere, headingWhere(where));
    put(
      locWords,
      location === 'asking'
        ? LOCATION_WORDS.asking
        : where === 'visitor'
          ? LOCATION_WORDS.back
          : LOCATION_WORDS.use,
    );
    locButton.disabled = location === 'asking';
    put(
      locNote,
      location === 'asking'
        ? ''
        : location === 'denied'
          ? LOCATION_WORDS.denied
          : location === 'failed'
            ? LOCATION_WORDS.failed
            : LOCATION_WORDS.promise,
    );
    container.dataset.status = location;
    put(keysHintElement, keysHint(where));
    put(backWords, backHomeWords(where));
    if (where === 'home') {
      put(elBoth, '');
      probe.both = null;
    }
    probe.where = where;
    probe.observer = observer;
    probe.location = location;
  };

  const changeObserver = (next: Observer, nextWhere: Where): void => {
    observer = next;
    where = nextWhere;
    settling = true;
    container.classList.add('is-settling');
    put(elCount, '…');
    previousFrame = null;
    ticker.clear();
    writeTicker(null);
    tickerList.textContent = '';
    tickerList.append(element('li', 'w-tick w-tick--wait', TICKER_WAITING));
    stationPass = { state: 'searching' };
    city =
      where === 'visitor' && cities !== null
        ? nearestCity(cities, next.latitudeDeg, next.longitudeDeg)
        : null;
    clear(true);
    view = HOME_VIEW;
    coast = null;
    host.setObserver(next, observerLabel(nextWhere), headingWhere(nextWhere), utcOffsetHours());
    searchStation(Date.now());
    writeLocation();
  };

  const useLocation = (): void => {
    if (where === 'visitor') {
      location = 'idle';
      changeObserver(DEFAULT_OBSERVER, 'home');
      return;
    }
    if (!('geolocation' in navigator)) {
      location = 'failed';
      writeLocation();
      return;
    }
    location = 'asking';
    writeLocation();
    // Asked once, on this press. The answer is used here and goes nowhere else.
    navigator.geolocation.getCurrentPosition(
      (position) => {
        const found: Observer = {
          latitudeDeg: position.coords.latitude,
          longitudeDeg: position.coords.longitude,
          heightKm: 0,
        };
        if (!isValidObserver(found)) {
          location = 'failed';
          writeLocation();
          return;
        }
        location = 'mine';
        changeObserver(found, 'visitor');
      },
      (error) => {
        location = error.code === error.PERMISSION_DENIED ? 'denied' : 'failed';
        writeLocation();
      },
      { enableHighAccuracy: false, timeout: LOCATION_TIMEOUT_MS, maximumAge: 0 },
    );
  };
  locButton.addEventListener('click', useLocation);

  // ---- picking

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
        host.problem('The path of the picked object could not be computed', error);
      });
  };

  /** The facts of the picked object this instant, or `null` while something they need has not arrived. */
  const factsNow = (): PickedFacts | null => {
    if (picked === null || lastFrame === null || gridState === 'loading' || gridState === 'idle')
      return null;
    if (picked.path === null) return null;
    const at = positionOf(picked.index);
    if (at === null) return null;
    const here = geodeticToEcef(observer.latitudeDeg, observer.longitudeDeg, observer.heightKm);
    const ground = ecefToGeodetic(at[0], at[1], at[2]);
    const identity = pickedIdentity(
      objectIds[picked.index] ?? 0,
      names[picked.index] ?? '',
      OBJECT_CLASSES[host.classCodes[picked.index] ?? -1] ?? null,
      picked.shortcut,
    );
    return {
      name: identity.name,
      kind: identity.kind,
      launchYear: host.launchYears[picked.index] ?? 0,
      rangeKm: Math.hypot(at[0] - here.x, at[1] - here.y, at[2] - here.z),
      // The horizon rule is the worker's, decided in double precision at its last answer.
      above: lastFrame.above[picked.index] === 1,
      where,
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
    if (pickLine.textContent !== parts.join('')) {
      pickLine.textContent = '';
      pickLine.append(
        element('span', 't-name', parts[0]),
        parts[1],
        element('span', 't-km', parts[2]),
        parts[3],
      );
    }
    put(pickPath, pathLine(periodMinutes[picked.index] ?? NaN, picked.stays));
    // Only now, with every part written, is the sentence given to the reader.
    pickBox.hidden = false;
    container.classList.add('has-pick');
    if (!picked.said) {
      picked.said = true;
      put(live, parts.join(''));
    }
  };

  const pick = (index: number, shortcut: Shortcut | null, follow: boolean): void => {
    if (lastFrame === null || lastFrame.placed[index] !== 1) return;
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
    };
    facts = null;
    factsAtMs = -Infinity;
    pickBox.hidden = true;
    container.classList.remove('has-pick');
    ring.classList.remove('is-new');
    void ring.getBoundingClientRect();
    ring.classList.add('is-new');
    host.setDim(DIM_OTHERS);
    for (const [noradId, button] of shortcutButtons) {
      button.setAttribute('aria-pressed', String(follow && shortcut?.noradId === noradId));
    }
    if (follow) coast = null;
    else if (wasFollowing) view = releasedFollow(view, observer.latitudeDeg, observer.longitudeDeg);
    loadPlaces();
    askPath();
  };

  /** Lets the picked object go. `home` also brings a followed view home. */
  function clear(home: boolean): void {
    const wasFollowing = picked?.following ?? false;
    picked = null;
    facts = null;
    probe.picked = null;
    pickBox.hidden = true;
    container.classList.remove('has-pick');
    ring.classList.remove('is-on');
    put(live, '');
    host.setDim(1);
    for (const button of shortcutButtons.values()) button.setAttribute('aria-pressed', 'false');
    if (wasFollowing) {
      view = home ? HOME_VIEW : releasedFollow(view, observer.latitudeDeg, observer.longitudeDeg);
      // What a test reads is true at once, not from the next frame on.
      probe.view = view;
    }
  }

  function goTo(shortcut: Shortcut): void {
    if (!active) return;
    // The same name again lets go.
    if (picked?.shortcut === shortcut && picked.following) {
      clear(true);
      return;
    }
    const index = indexOf(shortcut.noradId);
    if (index >= 0) pick(index, shortcut, true);
  }

  clearButton.addEventListener('click', () => {
    if (picked !== null && performance.now() - picked.atMs < CLEAR_GUARD_MS) return;
    clear(true);
  });
  back.addEventListener('click', () => {
    if (picked?.following === true) clear(true);
    view = HOME_VIEW;
    coast = null;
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
        if (
          x >= box.left - WORDS_GROUND.sidePx &&
          x <= box.right + WORDS_GROUND.sidePx &&
          y >= box.top - WORDS_GROUND.upDownPx &&
          y <= box.bottom + WORDS_GROUND.upDownPx
        ) {
          return true;
        }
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
    if (target.closest('#stage, .w-keys') !== null) return true;
    if (!container.contains(target) || target.closest(NOT_PICTURE) !== null) return false;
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
    coast = null;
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
      if (view.follow !== null) {
        view = releasedFollow(view, observer.latitudeDeg, observer.longitudeDeg);
        if (picked !== null) picked.following = false;
        for (const button of shortcutButtons.values()) button.setAttribute('aria-pressed', 'false');
      }
      return;
    }
    if (!press.drag || shownPose === null) return;
    const nowMs = performance.now();
    const dtS = Math.max(1, nowMs - press.lastMs) / 1000;
    const turn = dragTurn(
      event.clientX - press.lastX,
      event.clientY - press.lastY,
      degreesPerPixel(shownPose, height),
      observer.latitudeDeg + view.turnedLatitudeDeg,
    );
    press.lastX = event.clientX;
    press.lastY = event.clientY;
    press.lastMs = nowMs;
    view = turned(view, turn.latitudeDeg, turn.longitudeDeg, observer.latitudeDeg);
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
      if (!cancelled && !host.reducedMotion.matches && performance.now() - ended.lastMs < 80) {
        coast = ended.rate;
      }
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
    if (stepOrder.length === 0 || nowMs - stepOrderAtMs > STEP_ORDER_KEPT_MS) {
      const seen: [number, number, number][] = [];
      const unseen: number[] = [];
      for (let i = 0; i < lastFrame.above.length; i++) {
        if (lastFrame.above[i] !== 1) continue;
        const at = screenOf(i);
        if (at.visible) seen.push([i, Math.floor(at.y / STEP_ROW_PX), at.x]);
        else unseen.push(i);
      }
      seen.sort((a, b) => a[1] - b[1] || a[2] - b[2] || a[0] - b[0]);
      stepOrder = [...seen.map((entry) => entry[0]), ...unseen];
    }
    stepOrderAtMs = nowMs;
    if (stepOrder.length === 0) return;
    const at = picked === null ? -1 : stepOrder.indexOf(picked.index);
    const next =
      at < 0
        ? direction === 1
          ? 0
          : stepOrder.length - 1
        : (at + direction + stepOrder.length) % stepOrder.length;
    const index = stepOrder[next];
    if (index !== undefined) pick(index, null, false);
  };
  keys.addEventListener('keydown', (event) => {
    if (!active) return;
    if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
      event.preventDefault();
      step(event.key === 'ArrowRight' ? 1 : -1);
    }
  });
  window.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && active && picked !== null) clear(true);
  });

  // ---- the dashboard's own data: asked for when the dashboard is reached, never before

  function loadPlaces(): void {
    if (gridState !== 'idle') return;
    gridState = 'loading';
    fetch(snapshotUrl('places'))
      .then(async (response) => {
        if (!response.ok) throw new Error(`places.json answered ${String(response.status)}`);
        grid = readPlaceGrid((await response.json()) as PlaceGridFile);
        probe.placesLoaded = true;
      })
      .catch((error: unknown) => {
        // Without the grid a picked object's place is given as latitude and longitude.
        host.problem('The place lookup did not arrive', error);
      })
      .finally(() => {
        gridState = 'done';
        factsAtMs = -Infinity;
      });
  }
  let citiesAsked = false;
  const loadCities = (): void => {
    if (citiesAsked) return;
    citiesAsked = true;
    fetch(snapshotUrl('cities'))
      .then(async (response) => {
        if (!response.ok) throw new Error(`cities.csv answered ${String(response.status)}`);
        cities = parseCitiesCsv(await response.text());
        probe.citiesLoaded = true;
        if (where === 'visitor') {
          city = nearestCity(cities, observer.latitudeDeg, observer.longitudeDeg);
        }
      })
      .catch((error: unknown) => {
        // Without the list a visitor's line gives the two counts and no city.
        host.problem('The list of cities did not arrive', error);
      });
  };

  // ---- the sky looking up

  const domeContext = dome.getContext('2d');
  let domeSize = 0;
  let domeDrawnMs = -Infinity;
  const fitDome = (): void => {
    const size = Math.round(dome.getBoundingClientRect().width);
    if (size === 0 || size === domeSize) return;
    domeSize = size;
    const ratio = Math.min(window.devicePixelRatio || 1, 2);
    dome.width = Math.round(size * ratio);
    dome.height = Math.round(size * ratio);
    domeContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
    domeDrawnMs = -Infinity;
  };
  new ResizeObserver(fitDome).observe(dome);

  const drawDome = (tickMs: number): void => {
    const every = host.reducedMotion.matches ? DOME.everyReducedMs : DOME.everyMs;
    if (domeContext === null || domeSize === 0 || tickMs - domeDrawnMs < every) return;
    domeDrawnMs = tickMs;
    const context = domeContext;
    const centre = domeSize / 2;
    const radius = centre - DOME.padPx;
    const full = Math.PI * 2;
    context.clearRect(0, 0, domeSize, domeSize);
    context.lineWidth = 1;
    context.fillStyle = 'rgba(1, 2, 7, 0.5)';
    context.beginPath();
    context.arc(centre, centre, radius, 0, full);
    context.fill();
    context.strokeStyle = 'rgba(169, 180, 196, 0.42)';
    context.beginPath();
    context.arc(centre, centre, radius, 0, full);
    context.stroke();
    // The horizon rule: the ring the counted objects are inside.
    context.strokeStyle = 'rgba(255, 178, 77, 0.6)';
    context.beginPath();
    context.arc(centre, centre, radius * (1 - MIN_ELEVATION_DEG / 90), 0, full);
    context.stroke();
    context.strokeStyle = 'rgba(169, 180, 196, 0.5)';
    context.beginPath();
    context.moveTo(centre - 3, centre);
    context.lineTo(centre + 3, centre);
    context.moveTo(centre, centre - 3);
    context.lineTo(centre, centre + 3);
    context.stroke();
    context.font = '300 9.5px "Sofia Sans", "Segoe UI", sans-serif';
    context.textAlign = 'center';
    context.textBaseline = 'middle';
    context.fillStyle = 'rgba(169, 180, 196, 0.9)';
    for (const [azimuthDeg, letter] of [
      [0, 'N'],
      [90, 'E'],
      [180, 'S'],
      [270, 'W'],
    ] as const) {
      const at = skyDomePoint(azimuthDeg, 0, radius + 7.5);
      context.fillText(letter, centre + at.x, centre + at.y + 0.5);
    }
    const frame = lastFrame;
    if (frame === null || settling) return;
    // Between two answers an object moves on across the dome at the rate the last two give it.
    const earlier =
      previousFrame !== null && frame.timeMs - previousFrame.timeMs <= TICKER_MAX_STEP_MS
        ? previousFrame
        : null;
    const stepS = earlier === null ? 1 : Math.max(0.001, (frame.timeMs - earlier.timeMs) / 1000);
    const ahead = earlier === null ? 0 : Math.min(3, Math.max(0, drawnDtS)) / stepS;
    const elevationOf = (i: number): number => {
      const now = frame.elevationDeg[i] ?? NaN;
      return earlier === null ? now : now + (now - (earlier.elevationDeg[i] ?? now)) * ahead;
    };
    const azimuthOf = (i: number): number => {
      const now = frame.azimuthDeg[i] ?? NaN;
      if (earlier === null) return now;
      const turn = ((now - (earlier.azimuthDeg[i] ?? now) + 540) % 360) - 180;
      return now + turn * ahead;
    };
    // Below the rule first, cold and faint; then the counted ones in amber on top.
    for (const counted of [false, true]) {
      context.fillStyle = counted ? 'rgba(255, 186, 96, 0.9)' : 'rgba(140, 196, 242, 0.42)';
      const size = counted ? (domeSize > 200 ? 1.5 : 1.25) : 1;
      for (let i = 0; i < frame.placed.length; i++) {
        if (frame.placed[i] !== 1 || (frame.above[i] === 1) !== counted) continue;
        const elevation = elevationOf(i);
        if (!(elevation > 0)) continue;
        const at = skyDomePoint(azimuthOf(i), elevation, radius);
        context.fillRect(centre + at.x - size / 2, centre + at.y - size / 2, size, size);
      }
    }
    // The nearest object and, while it is up, the station: the same two the picture marks.
    const mark = (index: number, ringPx: number): void => {
      if (index < 0 || frame.placed[index] !== 1) return;
      const elevation = elevationOf(index);
      if (!(elevation > 0)) return;
      const at = skyDomePoint(azimuthOf(index), elevation, radius);
      context.strokeStyle = 'rgba(255, 246, 226, 0.95)';
      context.beginPath();
      context.arc(centre + at.x, centre + at.y, ringPx, 0, full);
      context.stroke();
    };
    mark(nearest, DOME.nearestRingPx);
    if (stationAbove) mark(stationIndex, DOME.stationRingPx);
    // A crossing just shown in the ticker: a short tick across the rule's ring at its azimuth.
    for (let k = flashes.length - 1; k >= 0; k--) {
      const flash = flashes[k];
      if (flash === undefined) continue;
      const age = (tickMs - flash.atMs) / DOME.flashMs;
      if (age >= 1) {
        flashes.splice(k, 1);
        continue;
      }
      const from = skyDomePoint(flash.azimuthDeg, MIN_ELEVATION_DEG + 7, radius);
      const to = skyDomePoint(flash.azimuthDeg, MIN_ELEVATION_DEG - 7, radius);
      const strength = String(Math.max(0, 1 - age));
      context.strokeStyle =
        flash.type === 'rise'
          ? `rgba(255, 246, 226, ${strength})`
          : `rgba(169, 180, 196, ${strength})`;
      context.lineWidth = 1.5;
      context.beginPath();
      context.moveTo(centre + from.x, centre + from.y);
      context.lineTo(centre + to.x, centre + to.y);
      context.stroke();
      context.lineWidth = 1;
    }
  };

  // ---- what is pinned to the picture, placed every frame

  let anchor: { x: number; y: number } | null = null;
  let anchorAtMs = -Infinity;
  const place = (target: HTMLElement, x: number, y: number): void => {
    target.style.transform = `translate(${String(Math.round(x))}px, ${String(Math.round(y))}px)`;
  };

  /** One marked object: a pale point over its own, so the one a note means can be told from its neighbours. */
  const drawMarked = (context: CanvasRenderingContext2D, index: number): void => {
    if (index < 0 || index === picked?.index) return;
    const at = screenOf(index);
    if (!at.visible) return;
    const { x, y } = at;
    context.fillStyle = MARKED_POINT.halo;
    context.beginPath();
    context.arc(x, y, MARKED_POINT.sizePx / 2, 0, Math.PI * 2);
    context.fill();
    context.fillStyle = MARKED_POINT.core;
    context.beginPath();
    context.arc(x, y, MARKED_POINT.sizePx * 0.28, 0, Math.PI * 2);
    context.fill();
  };

  const drawPath = (): void => {
    if (overlayContext === null || projector === null) return;
    const context = overlayContext;
    context.clearRect(0, 0, width, height);
    if (!settling) {
      drawMarked(context, nearest);
      if (stationAbove) drawMarked(context, stationIndex);
    }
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

  writeLocation();
  writeTicker(null);
  searchStation(Date.now());
  if (host.direct) {
    // The story was skipped: one quiet way to it, beside the credit.
    const story = element('a', 'credit__story', SEE_THE_STORY);
    story.href = window.location.pathname;
    host.credit.append(' ', story);
  }

  return {
    probe,

    frame(frame) {
      const first = lastFrame === null;
      if (
        !settling &&
        lastFrame !== null &&
        frame.timeMs - lastFrame.timeMs <= TICKER_MAX_STEP_MS
      ) {
        previousFrame = lastFrame;
        const latest = ticker.offer(
          crossingsBetween(
            lastFrame.elevationDeg,
            frame.elevationDeg,
            frame.azimuthDeg,
            lastFrame.above,
            frame.above,
            frame.timeMs,
          ),
          frame.timeMs,
        );
        writeTicker(latest);
      } else {
        previousFrame = null;
      }
      lastFrame = frame;
      settling = false;
      container.classList.remove('is-settling');
      put(elCount, formatCount(frame.aboveCount));
      probe.timeMs = frame.timeMs;
      probe.above = frame.aboveCount;
      writeOverhead(frame);
      writeNearest(frame);
      stationAbove = stationIndex >= 0 && frame.above[stationIndex] === 1;
      writeStation(frame.timeMs);
      if (where === 'visitor') countHome(frame);
      if (picked !== null) askPath();
      // Only now, with every number written, is the dashboard given to the reader.
      if (first) container.hidden = false;
      probe.ready = true;
    },

    pose(dtS, aspect, atRest) {
      // Reached in one step, from a frame in which nothing of the dashboard was shown: the view
      // is the home view at once, not a glide from wherever it was left.
      const arriving = atRest && !active;
      if (atRest !== active) {
        active = atRest;
        probe.active = active;
        container.inert = !active;
        if (!active) {
          // Leaving the dashboard lets go of what was picked and brings the view home.
          clear(true);
          view = HOME_VIEW;
          coast = null;
          press = null;
          hoverAt = null;
          document.documentElement.classList.remove('is-dragging');
          setCursor('');
        }
      }
      if (coast !== null && press === null) {
        view = turned(
          view,
          coast.latitudeDegS * dtS,
          coast.longitudeDegS * dtS,
          observer.latitudeDeg,
        );
        coast = coasted(coast, dtS);
      }
      if (picked?.following === true) {
        const at = positionOf(picked.index);
        if (at !== null) {
          const ground = ecefToGeodetic(at[0], at[1], at[2]);
          view = {
            turnedLatitudeDeg: 0,
            turnedLongitudeDeg: 0,
            follow: {
              latitudeDeg: ground.latitudeDeg,
              longitudeDeg: ground.longitudeDeg,
              radius: Math.hypot(at[0], at[1], at[2]) / SCENE_UNIT_KM,
            },
          };
        }
      }
      const wanted = dashboardPose(observer.latitudeDeg, observer.longitudeDeg, view, aspect);
      shownPose =
        shownPose === null || ((!active || arriving) && !settling && shownShare === 0)
          ? wanted
          : glided(
              shownPose,
              wanted,
              press?.drag === true ? DRAG_FOLLOW_RATE : GLIDE_RATE,
              dtS,
              host.reducedMotion.matches,
            );
      probe.view = view;
      probe.gliding = shownPose !== wanted;
      probe.away = isAway(view);
      probe.dragging = press?.drag === true;
      return shownPose;
    },

    draw(nextProjector, drawnMs, tickMs, show) {
      projector = nextProjector;
      shownShare = show;
      drawnDtS = lastFrame === null ? 0 : (drawnMs - lastFrame.timeMs) / 1000;
      // The way home is offered only while the dashboard is the screen at rest.
      back.hidden = !(active && isAway(view));
      if (show === 0 && picked === null) return;
      drawDome(tickMs);

      // The leader: the nearest note's own hairline runs on, out of the margin, to the object.
      if (tickMs - anchorAtMs > 500) {
        anchorAtMs = tickMs;
        const base = container.getBoundingClientRect();
        const box = noteNearest.getBoundingClientRect();
        anchor = { x: box.right - base.left, y: box.top + 0.5 - base.top };
      }
      const near = nearest >= 0 ? screenOf(nearest) : null;
      if (near?.visible === true && anchor !== null && !settling && near.x > anchor.x + 60) {
        const dx = near.x - anchor.x;
        const dy = near.y - anchor.y;
        const length = Math.hypot(dx, dy) || 1;
        const share = Math.max(0, (length - LEADER_RING_PX) / length);
        leaderLine.setAttribute(
          'points',
          `${anchor.x.toFixed(1)},${anchor.y.toFixed(1)} ${(anchor.x + dx * share).toFixed(1)},${(anchor.y + dy * share).toFixed(1)}`,
        );
        leaderRing.setAttribute('cx', near.x.toFixed(1));
        leaderRing.setAttribute('cy', near.y.toFixed(1));
        leader.style.opacity = '';
      } else {
        leader.style.opacity = '0';
      }

      // The station's label, only while it is above the rule.
      const station = stationAbove && !settling ? screenOf(stationIndex) : null;
      if (station?.visible === true) {
        place(pinStation, station.x + 12, station.y - 7);
        pinStation.style.opacity = '';
      } else {
        pinStation.style.opacity = '0';
      }

      // Under the pointer: which object a click would pick.
      hover = hoverAt === null || press !== null ? -1 : search(hoverAt.x, hoverAt.y, hoverAt.type);
      const hovered = hover >= 0 && hover !== picked?.index ? screenOf(hover) : null;
      if (hovered?.visible === true) {
        place(hoverRing, hovered.x, hovered.y);
        hoverRing.classList.add('is-on');
      } else {
        hoverRing.classList.remove('is-on');
      }
      if (press?.drag !== true) setCursor(!active ? '' : hover >= 0 ? 'pointer' : 'grab');
      probe.hover = hover;

      // The picked object: its sentence, its ring and its line.
      let ringAt: { x: number; y: number } | null = null;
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
      drawPath();
      probe.picked =
        picked === null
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

    reached() {
      loadCities();
      loadPlaces();
    },

    get notesEndPx() {
      return anchor?.x ?? 0;
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      overlay.width = Math.round(width * ratio);
      overlay.height = Math.round(height * ratio);
      overlayContext?.setTransform(ratio, 0, 0, ratio, 0, 0);
      anchorAtMs = -Infinity;
      fitDome();
    },
  };
}
