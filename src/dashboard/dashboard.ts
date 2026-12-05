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
  MORE_BELOW_NOTES,
  nearestIndex,
  nearestParts,
  observerLabel,
  OVERHEAD_HEADING,
  overheadLabel,
  SEE_THE_STORY,
  SHORTCUTS,
  SHORTCUTS_LEAD,
  shortcutTitle,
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
import { LEVELS, PHONE_QUERY } from '../core/device-level.ts';
import { ecefToGeodetic } from '../core/geodesy.ts';
import { DEFAULT_OBSERVER, isValidObserver, MIN_ELEVATION_DEG } from '../core/observer-geometry.ts';
import { formatCount } from '../core/phrases.ts';
import { formatClock, PENANG_UTC_OFFSET_HOURS } from '../core/stop-one-words.ts';
import { crossingsBetween, Ticker, TICKER_MAX_STEP_MS, type Crossing } from '../core/ticker.ts';
import type { Observer } from '../core/types.ts';
import { elementFacts } from '../data/element-facts.ts';
import type { FrameResponse, OrbitClient } from '../data/orbit-client.ts';
import { snapshotUrl } from '../data/snapshot-loader.ts';
import { type CameraPose } from '../scene/camera-pose.ts';
import { SCENE_UNIT_KM, STOP_ONE_VIEW, STOP_ONE_VIEW_PORTRAIT } from '../scene/constants.ts';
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
  releasedFollow,
  turned,
  type TurnRate,
  type ViewState,
} from '../scene/dashboard-view.ts';
import {
  labelOffset,
  labelSide,
  type LabelBox,
  type LabelPoint,
  type LabelSide,
} from '../scene/label-side.ts';
import {
  canBePicked,
  SENTENCE_AT_TOP,
  sentencePlace,
  type SentencePlace,
} from '../scene/picking.ts';
import type { Projector } from '../scene/projection.ts';
import { mountPictureTouch, placeLookup } from '../touch/picture-touch.ts';

// ---- the settled values of the dashboard's own drawing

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
/** What is picture outright: the stage behind the words, and the keyboard's outline over it. */
const PICTURE = '#stage, .w-keys';
/** What in the dashboard is never picture: its controls, its own small pictures and the strip. */
const NOT_PICTURE = 'button, a, canvas, input, .w-kinds__strip';
/** The sky dome: how often it is drawn, its margin, and the sizes of its marks, in CSS pixels. */
const DOME = {
  everyReducedMs: 1000,
  padPx: 13,
  flashMs: 2600,
  nearestRingPx: 4.5,
  stationRingPx: 3,
} as const;
/**
 * The phone layout: a pinned first screen, then the notes scrolling up over the picture.
 * The first screen's words give way over `wordsGoShare` of the window's height as the notes
 * come up; the page's credit steps out while the notes cross the bottom edge, from
 * `creditFromPx` above it until their end is `creditToPx` above it; and a shortcut pressed
 * among the notes brings the picture back, `backPx` short of where the notes begin.
 */
const PHONE = {
  wordsGoShare: 0.42,
  wordsSteps: 50,
  creditFromPx: 30,
  creditToPx: 70,
  backPx: 2,
  /** A note counts as under the name's row from this far below the name, in CSS pixels. */
  nameClearPx: 14,
  /** The notes' place in the page is read again this often, in milliseconds. */
  measureEveryMs: 500,
  /** Whether a picked object is under its own sentence is looked at this often, in milliseconds. */
  sentenceEveryMs: 200,
  /** The leader's line begins this far off the screen, so only the ring at its end is seen. */
  noLeaderPx: 1e6,
  /** No shift of the picture in a tall frame: the window is aimed for it. */
  shift: { x: 0, y: 0 },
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
  /** The columns of the element sets an orbit is computed from, as the first picture loaded them. */
  readonly elementOrbit: string;
  /** The other columns of the element sets, for the objects' names. */
  readonly elementOther: string;
  /** Class code, story group and launch year of each object, in the worker's order. */
  readonly classCodes: Uint8Array;
  readonly groups: Uint8Array;
  readonly launchYears: Uint16Array;
  readonly reducedMotion: MediaQueryList;
  /** True when the page was opened on the dashboard, with the story skipped. */
  readonly direct: boolean;
  /** False where still pictures stand in for the moving one: nothing in them can be picked or followed. */
  readonly hasPicture: boolean;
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
  /**
   * The place's label as it was last placed: its side, its mark, its size, and the centre of the
   * nearest object's ring where that was counted. Null before the label was first placed here.
   */
  placeLabel: {
    side: LabelSide;
    mark: LabelPoint;
    box: LabelBox;
    ring: LabelPoint | null;
  } | null;
}

/** The dashboard, as the page drives it. */
export interface Dashboard {
  readonly probe: DashboardProbe;
  /** A new answer of the worker, for the present observer. */
  frame(frame: FrameResponse): void;
  /**
   * The worker now computes from newer element sets. The next answer is not
   * compared with the one before it, since a point that moved with its data did not
   * cross the horizon, and the space station's next pass is found again.
   */
  dataChanged(): void;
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
  /**
   * Where the place's label stands this frame, as offsets from its mark in CSS pixels: on the
   * right, or below or above when the nearest object's ring would land on it. `marked` is false
   * where the nearest object is not marked on the picture; the label is then on the right.
   */
  placeLabel(mark: LabelPoint, box: LabelBox, marked: boolean): LabelPoint;
  resize(width: number, height: number): void;
  /** How often the small sky dome is drawn, in milliseconds: the level of the picture decides. */
  setDomeMs(everyMs: number): void;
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
  const { names, periodMinutes } = elementFacts(host.elementOrbit, host.elementOther, objectIds);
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
    button.title = shortcutTitle(names[index] ?? '', true);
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
  const domeCaption = element('p', 'w-read w-domenote', DOME_CAPTION);
  tickerSection.append(domeCaption, tickerList);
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

  // On a phone the same elements stand in two parts: a pinned first screen with the sentence,
  // the picture and the ticker, then the other notes, which scroll up over the picture.
  const first = element('div', 'w-first');
  const rest = element('div', 'w-rest');
  const domeRow = element('div', 'w-domerow');
  const moreNotes = element('p', 'w-more w-more--notes', MORE_BELOW_NOTES);
  const moreNotesLine = element('span', 'w-more__line');
  moreNotesLine.setAttribute('aria-hidden', 'true');
  moreNotes.append(moreNotesLine);

  const back = element('button', 'w-back');
  back.type = 'button';
  back.hidden = true;
  const backMark = element('i', '');
  backMark.setAttribute('aria-hidden', 'true');
  const backWords = element('span', '');
  back.append(backMark, backWords);

  // ---- the picture under the pointer and the picked object: the unit every touched screen shares
  const problem = (what: string, error: unknown): void => {
    host.problem(what, error);
  };
  const places = placeLookup(problem);
  const touch = mountPictureTouch({
    container,
    picture: PICTURE,
    notPicture: NOT_PICTURE,
    keys,
    words: { box: pickBox, line: pickLine, path: pickPath, clear: clearButton },
    orbit,
    objectIds,
    names,
    periodMinutes,
    classCodes: host.classCodes,
    launchYears: host.launchYears,
    places,
    reducedMotion: host.reducedMotion,
    observer: () => observer,
    where: () => where,
    escapeFirst: false,
    focusPictureAfterClear: false,
    pressed: () => {
      coast = null;
    },
    dragBegan: () => {
      if (view.follow === null) return;
      view = releasedFollow(view, observer.latitudeDeg, observer.longitudeDeg);
      touch.unfollow();
      for (const button of shortcutButtons.values()) button.setAttribute('aria-pressed', 'false');
    },
    dragged: (dxPx, dyPx) => {
      if (shownPose === null) return { latitudeDeg: 0, longitudeDeg: 0 };
      const turn = dragTurn(
        dxPx,
        dyPx,
        degreesPerPixel(shownPose, height),
        observer.latitudeDeg + view.turnedLatitudeDeg,
      );
      view = turned(view, turn.latitudeDeg, turn.longitudeDeg, observer.latitudeDeg);
      return turn;
    },
    dragEnded: (rate) => {
      if (rate !== null) coast = rate;
    },
    picked: (now, wasFollowing) => {
      host.setDim(DIM_OTHERS);
      for (const [noradId, button] of shortcutButtons) {
        button.setAttribute(
          'aria-pressed',
          String(now.follow && now.shortcut?.noradId === noradId),
        );
      }
      if (now.follow) coast = null;
      else if (wasFollowing) {
        view = releasedFollow(view, observer.latitudeDeg, observer.longitudeDeg);
      }
    },
    cleared: (wasFollowing, home) => {
      probe.picked = null;
      host.setDim(1);
      for (const button of shortcutButtons.values()) button.setAttribute('aria-pressed', 'false');
      if (wasFollowing) {
        view = home ? HOME_VIEW : releasedFollow(view, observer.latitudeDeg, observer.longitudeDeg);
        // What a test reads is true at once, not from the next frame on.
        probe.view = view;
      }
    },
    underlay: (context) => {
      if (settling) return;
      drawMarked(context, nearest);
      if (stationAbove) drawMarked(context, stationIndex);
    },
    problem,
  });
  const { overlay, ring, hoverRing, live } = touch;
  const { positionOf, screenOf } = touch;

  const phoneLayout = window.matchMedia(PHONE_QUERY);
  let phone: boolean | null = null;
  /** Puts every element where the layout in force has it. The elements are the same ones on both. */
  const arrange = (): void => {
    if (phone === phoneLayout.matches) return;
    phone = phoneLayout.matches;
    container.classList.toggle('is-phone', phone);
    if (phone) {
      first.append(
        leader,
        overlay,
        hoverRing,
        ring,
        pinStation,
        keys,
        sentence,
        pickBox,
        tickerSection,
        moreNotes,
      );
      domeRow.append(domeFigure, domeCaption);
      // The control comes before the line it adds, so it does not move away from the finger that pressed it.
      rest.append(noteNearest, noteStation, go, domeRow, kinds, loc, elBoth, more);
      container.append(first, rest, live, back);
      left.remove();
      foot.remove();
    } else {
      head.append(sentence, elBoth, loc);
      notes.append(noteNearest, noteStation);
      left.append(head, go, notes, pickBox);
      tickerSection.prepend(domeCaption);
      foot.append(domeFigure, tickerSection, kinds);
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
      first.remove();
      rest.remove();
      domeRow.remove();
      moreNotes.remove();
      first.style.removeProperty('--words');
      document.documentElement.classList.remove('notes-up', 'notes-under');
      container.classList.remove('pick-low');
    }
  };
  arrange();
  /**
   * On a phone: where the notes' block begins and ends in the page, where its first note
   * begins, the bottom of the name's row with its clearance, and what was last said of them.
   */
  let restTopPx = 0;
  let notesEndPagePx = 0;
  let firstNotePagePx = 0;
  let nameRowPx = 0;
  let wordsShown = -1;
  let notesUp = false;
  let notesUnder = false;
  let notesAtMs = -Infinity;
  const nameRow = document.getElementById('wordmark');
  /** On a phone: where the picked object's sentence stands, for which object, and when it was last looked at. */
  let sentenceAt: SentencePlace = SENTENCE_AT_TOP;
  let sentenceFor = -1;
  let sentenceAtMs = -Infinity;
  const sentenceToTop = (): void => {
    if (sentenceAt.low) container.classList.remove('pick-low');
    sentenceAt = SENTENCE_AT_TOP;
    sentenceAtMs = -Infinity;
  };
  /**
   * On a phone the picked object's sentence lies over the top of the picture: if the object's
   * ring is under it, the sentence goes to the bottom, and back when the object has left.
   */
  const keepSentenceClear = (tickMs: number, ringAt: { x: number; y: number } | null): void => {
    const index = touch.pickedIndex;
    if (index !== sentenceFor) {
      sentenceFor = index;
      sentenceToTop();
    }
    if (index < 0 || ringAt === null || pickBox.hidden) return;
    if (tickMs - sentenceAtMs < PHONE.sentenceEveryMs) return;
    sentenceAtMs = tickMs;
    const base = first.getBoundingClientRect();
    const box = pickBox.getBoundingClientRect();
    if (box.height <= 0) return;
    const next = sentencePlace(sentenceAt, ringAt.y, {
      top: box.top - base.top,
      bottom: box.bottom - base.top,
    });
    if (next.low !== sentenceAt.low) container.classList.toggle('pick-low', next.low);
    sentenceAt = next;
  };
  const measureNotes = (): void => {
    restTopPx = rest.getBoundingClientRect().top + window.scrollY;
    // The notes end at their last line, not at the room kept under them.
    notesEndPagePx = more.getBoundingClientRect().bottom + window.scrollY;
    firstNotePagePx = noteNearest.getBoundingClientRect().top + window.scrollY;
    nameRowPx = nameRow === null ? 0 : nameRow.getBoundingClientRect().bottom + PHONE.nameClearPx;
  };
  let domeEveryMs: number = LEVELS.full.domeMs;

  // ---- state
  let where: Where = 'home';
  let observer: Observer = DEFAULT_OBSERVER;
  let location: DashboardProbe['location'] = 'idle';
  let lastFrame: FrameResponse | null = null;
  let previousFrame: FrameResponse | null = null;
  /** True from a change of observer until the first answer for the new one. */
  let settling = false;
  /** True from a change of element sets until the first answer from the new ones. */
  let newData = false;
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
  let city: NearestCity | null = null;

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
    placeLabel: null,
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
    touch.clear(true);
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

  // ---- a shortcut: the camera flies to its object, picks it and follows it

  /** A shortcut whose object has no position cannot be pressed, and says why. */
  const writeShortcuts = (frame: FrameResponse): void => {
    for (const [noradId, button] of shortcutButtons) {
      const index = indexOf(noradId);
      const there = canBePicked(frame.placed, index);
      if (button.disabled === there) {
        button.disabled = !there;
        button.title = shortcutTitle(names[index] ?? '', there);
      }
    }
  };

  function goTo(shortcut: Shortcut): void {
    if (!active) return;
    // The same name again lets go.
    if (touch.pickedShortcut === shortcut && touch.following) {
      touch.clear(true);
      return;
    }
    const index = indexOf(shortcut.noradId);
    if (index >= 0) touch.pick(index, shortcut, true);
    // On a phone the shortcuts are down among the notes: the picture, where the object's
    // sentence is, is brought back into view.
    if (phone === true) {
      const toPx = Math.round(restTopPx - height) - PHONE.backPx;
      if (window.scrollY > toPx) {
        window.scrollTo({ top: toPx, behavior: host.reducedMotion.matches ? 'auto' : 'smooth' });
      }
    }
  }

  back.addEventListener('click', () => {
    if (touch.following) touch.clear(true);
    view = HOME_VIEW;
    coast = null;
  });

  // ---- the dashboard's own data: asked for when the dashboard is reached, never before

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
    const every = host.reducedMotion.matches ? DOME.everyReducedMs : domeEveryMs;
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
    const ahead = earlier === null ? 0 : Math.min(3, Math.max(0, touch.drawnDtS)) / stepS;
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
  /** The side of its mark the place's label stands on. */
  let placeLabelSide: LabelSide = 'right';
  let anchorAtMs = -Infinity;
  const place = (target: HTMLElement, x: number, y: number): void => {
    target.style.transform = `translate(${String(Math.round(x))}px, ${String(Math.round(y))}px)`;
  };

  /** One marked object: a pale point over its own, so the one a note means can be told from its neighbours. */
  const drawMarked = (context: CanvasRenderingContext2D, index: number): void => {
    if (index < 0 || index === touch.pickedIndex) return;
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
        !newData &&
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
      newData = false;
      container.classList.remove('is-settling');
      put(elCount, formatCount(frame.aboveCount));
      probe.timeMs = frame.timeMs;
      probe.above = frame.aboveCount;
      writeOverhead(frame);
      writeNearest(frame);
      writeShortcuts(frame);
      stationAbove = stationIndex >= 0 && frame.above[stationIndex] === 1;
      writeStation(frame.timeMs);
      if (where === 'visitor') countHome(frame);
      touch.frame(frame);
      // Only now, with every number written, is the dashboard given to the reader.
      if (first) container.hidden = false;
      probe.ready = true;
    },

    dataChanged() {
      newData = true;
      stationPass = { state: 'searching' };
      searchStation(Date.now());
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
          touch.setActive(false);
          view = HOME_VIEW;
          coast = null;
        } else touch.setActive(host.hasPicture);
      }
      if (coast !== null && !touch.pressing) {
        view = turned(
          view,
          coast.latitudeDegS * dtS,
          coast.longitudeDegS * dtS,
          observer.latitudeDeg,
        );
        coast = coasted(coast, dtS);
      }
      if (touch.following) {
        const at = positionOf(touch.pickedIndex);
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
      const wanted =
        phone === true
          ? dashboardPose(
              observer.latitudeDeg,
              observer.longitudeDeg,
              view,
              aspect,
              STOP_ONE_VIEW_PORTRAIT,
              PHONE.shift,
            )
          : dashboardPose(observer.latitudeDeg, observer.longitudeDeg, view, aspect, STOP_ONE_VIEW);
      shownPose =
        shownPose === null || ((!active || arriving) && !settling && shownShare === 0)
          ? wanted
          : glided(
              shownPose,
              wanted,
              touch.dragging ? DRAG_FOLLOW_RATE : GLIDE_RATE,
              dtS,
              host.reducedMotion.matches,
            );
      probe.view = view;
      probe.gliding = shownPose !== wanted;
      probe.away = isAway(view);
      probe.dragging = touch.dragging;
      return shownPose;
    },

    draw(nextProjector, drawnMs, tickMs, show) {
      touch.view(nextProjector, drawnMs);
      shownShare = show;
      // The way home is offered only while the dashboard is the screen at rest.
      back.hidden = !(active && isAway(view));
      if (phone === true) {
        // The first screen's words give way as the notes come up over the picture, and the
        // page's credit steps out while the notes cross the bottom edge.
        // The notes grow and shrink with their live words, so their place is read again.
        if (tickMs - notesAtMs > PHONE.measureEveryMs) {
          notesAtMs = tickMs;
          measureNotes();
        }
        // Measured from the top edge of the notes' block itself, so the words have gone by
        // the time the first note reaches them.
        const top = restTopPx - window.scrollY;
        const gone = Math.max(0, Math.min(1, (height - top) / (PHONE.wordsGoShare * height)));
        const words = Math.round((1 - gone) * PHONE.wordsSteps) / PHONE.wordsSteps;
        if (words !== wordsShown) {
          wordsShown = words;
          first.style.setProperty('--words', String(words));
        }
        const up =
          show > 0 &&
          top < height - PHONE.creditFromPx &&
          notesEndPagePx - window.scrollY > height - PHONE.creditToPx;
        if (up !== notesUp) {
          notesUp = up;
          document.documentElement.classList.toggle('notes-up', up);
        }
        // While any note is under the name's row, the row stands on its own ground.
        const under =
          firstNotePagePx - window.scrollY < nameRowPx && notesEndPagePx - window.scrollY > 0;
        if (under !== notesUnder) {
          notesUnder = under;
          document.documentElement.classList.toggle('notes-under', under);
        }
      }
      if (show === 0 && touch.pickedIndex < 0) return;
      drawDome(tickMs);

      // The leader: the nearest note's own hairline runs on, out of the margin, to the object.
      if (tickMs - anchorAtMs > 500) {
        anchorAtMs = tickMs;
        const base = container.getBoundingClientRect();
        const box = noteNearest.getBoundingClientRect();
        // On a phone the note is below, with the others: the object keeps its ring and has no line.
        anchor =
          phone === true
            ? { x: -PHONE.noLeaderPx, y: 0 }
            : { x: box.right - base.left, y: box.top + 0.5 - base.top };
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

      // Under the pointer, and the picked object: its sentence, its ring and its line.
      touch.draw(tickMs);
      probe.hover = touch.hover;
      probe.picked = touch.probe();
      if (phone === true) keepSentenceClear(tickMs, probe.picked?.ring ?? null);
    },

    reached() {
      loadCities();
      void places.load().then(() => {
        probe.placesLoaded = places.grid !== null;
      });
    },

    get notesEndPx() {
      return anchor?.x ?? 0;
    },

    placeLabel(mark, box, marked) {
      const near = marked && nearest >= 0 && !settling ? screenOf(nearest) : null;
      const ringAt = near?.visible === true ? { x: near.x, y: near.y } : null;
      placeLabelSide = labelSide(placeLabelSide, mark, ringAt, box);
      probe.placeLabel = { side: placeLabelSide, mark, box, ring: ringAt };
      return labelOffset(placeLabelSide, box);
    },

    setDomeMs(everyMs) {
      domeEveryMs = everyMs;
    },

    resize(nextWidth, nextHeight) {
      width = nextWidth;
      height = nextHeight;
      arrange();
      if (phone === true) measureNotes();
      touch.resize(width, height);
      anchorAtMs = -Infinity;
      fitDome();
    },
  };
}
