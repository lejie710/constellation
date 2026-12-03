/**
 * The page's entry: the first screen. It shows the sentence at once, then a
 * still Earth, then the live picture, in that order, each as soon as what it
 * needs has arrived:
 *
 * 1. The sentence is in the page itself; its number's place is held open.
 * 2. With the two small pictures of the Earth: the Earth, the observer's
 *    mark, the horizon ring and the pinned labels.
 * 3. With the element sets, read and computed in the orbit worker: every
 *    object as a point, the number in the sentence, and from then on a new
 *    answer every second.
 * 4. After that, what the first picture does not wait for: the trails (from
 *    the worker alone), what each object is, and the larger pictures of the
 *    Earth, each on its own and none holding up another.
 *
 * The opening camera move begins with the first points, so that it carries
 * them. When a step fails the page says what is missing and keeps the rest.
 *
 * The dashboard, the last stop, is not part of this file's load: its script,
 * its style sheet and its data are asked for after the first picture, and it
 * builds its own part of the page (`src/dashboard`).
 *
 * Everything that changes with time or scroll happens in one animation frame.
 */
import { mountChrome, type ChromeProbe } from './chrome/chrome.ts';
import type { Foot } from './chrome/foot.ts';
import type { QuestionsDatabase } from './core/foot-words.ts';
import { WGS84_SEMI_MAJOR_AXIS_KM } from './core/geodesy.ts';
import {
  DEFAULT_OBSERVER,
  footprintAngleDeg,
  isValidObserver,
  MIN_ELEVATION_DEG,
} from './core/observer-geometry.ts';
import { formatCount, formatUtcDate } from './core/phrases.ts';
import {
  catalogueJunk,
  countDrawn,
  CURVE_HEADING,
  dayText,
  junkOpening,
  junkSmallLine,
  sinceOpening,
  sinceYear,
  whoseOpening,
  whoseSmallLine,
  yearByLine,
  yearCountLine,
  type DrawnCounts,
} from './core/story-words.ts';
import {
  dataCredit,
  formatClock,
  noObjectsLine,
  PENANG_UTC_OFFSET_HOURS,
  ringLabel,
  ruleLine,
  ruleLineWithoutPicture,
  type WindowCount,
} from './core/stop-one-words.ts';
import { sunDirectionEcef } from './core/sun.ts';
import { TICKER_MIN_GAP_MS } from './core/ticker.ts';
import { parseUtcTimestamp } from './core/time.ts';
import type { Observer } from './core/types.ts';
import {
  CURVE_BOX,
  curvePath,
  curveTicks,
  dialReading,
  lastYearFrom,
  markerPlace,
} from './core/year-dial.ts';
import {
  classesByObject,
  parseDrawnCsv,
  storyAttributesByObject,
  type StoryAttributes,
} from './data/drawn-csv.ts';
import { parseHistoryCsv, type YearlyHistory } from './data/history-csv.ts';
import { OrbitClient, type FrameResponse, type OrbitPort } from './data/orbit-client.ts';
import {
  fetchDrawnCsv,
  fetchEarthImage,
  fetchElementColumns,
  fetchHistoryCsv,
  fetchMeta,
} from './data/snapshot-loader.ts';
import {
  allocateTrailBuffers,
  CLASS_CODE_BEFORE_KNOWN,
  packTrails,
  trailCapacity,
  TrailHistory,
  type TrailBuffers,
} from './scene/attributes.ts';
import {
  askPose,
  blendPoses,
  openingHeightFactor,
  sceneFromEcefKm,
  sceneFromGeodetic,
  wholeEarthPose,
  windowPose,
  windowViewOver,
  type CameraPose,
} from './scene/camera-pose.ts';
import {
  ATMOSPHERE,
  FRAME_INTERVAL_MS,
  HORIZON_RING,
  MAX_PIXEL_RATIO,
  OBSERVER_MARKER,
  OPENING,
  STOP_ONE_VIEW,
  TRAILS,
} from './scene/constants.ts';
import { ASK_SEGMENT, askSegment, askShares, NO_EMPHASIS } from './ask/ask-plan.ts';
import type { Ask, AskProbe } from './ask/ask.ts';
import type { QuestionId } from './core/answer-words.ts';
import type { Dashboard, DashboardProbe } from './dashboard/dashboard.ts';
import { createGlobeScene, type GlobeScene } from './scene/globe-scene.ts';
import { destination, projectorFor, projectPoint, type Projector } from './scene/projection.ts';
import { pixelOf, placeOf, ScrollDriver, smoothBetween } from './story/scroll-driver.ts';
import {
  cameraShares,
  colourLook,
  STORY_COMPLETE,
  storyLandmarksPx,
  storySegments,
  wordShows,
  type StoryScroll,
  type WordShows,
} from './story/story-plan.ts';

/** The ring, its label and the trails are gone by this share of that stretch, eased. */
const LEAVING_DONE = 0.4;
/** On the way home the ring, its label, the trails and the air return between these shares of that stretch, eased. */
const HOME_RETURNS: readonly [number, number] = [0.55, 0.95];
/**
 * At the dashboard the ring's label is shown only clear of the words: not in
 * the left margin above this share of the height, not below the second share
 * (the row at the foot), and not within so many pixels of the place's label.
 */
const RING_LABEL_CLEAR = {
  left: 0.345,
  top: 0.53,
  bottom: 0.72,
  fromPlacePx: 260,
  /** Nearer the ring's edge than this, the place's own name is not shown either. */
  nameFromRingPx: 130,
  /** The label begins at least this far right of the notes, in pixels. */
  fromNotesPx: 22,
  /** Where the style sheet puts the label when it stands inside the ring: this far right of its point. */
  insidePx: 34,
  /**
   * The label belongs to the ring's line. Kept clear of the notes it may begin up to this far
   * inside the ring (at rest it is about 80); pushed further it would read as a label of
   * something else, and is not shown.
   */
  maxFromRingPx: 140,
  /** The bearing the label takes first at the dashboard, in degrees; it leaves it only for a clearly better one. */
  firstBearingDeg: 258,
  /** The ring's leftmost point on screen is looked for at bearings this far apart, in degrees. */
  searchStepDeg: 12,
  /** The label moves to another bearing only for a point this much further left, so it does not flicker. */
  searchKeepPx: 4,
} as const;
/** The air at the Earth's edge steps back between these shares of the stretch. */
const AIR_STEPS_BACK: readonly [number, number] = [0.3, 0.9];
/**
 * The words and colours of the later stops come in over this long once their
 * numbers are written, in milliseconds: a reader who is already there when
 * the files arrive sees them come, not switch on.
 */
const STORY_ARRIVES_MS = 1200;
/** How fast the marker on the curve goes to the dial's year, per second. */
const MARKER_FOLLOW_RATE = 16;
/** Within this many years the marker takes the dial's year exactly. */
const MARKER_SNAP_YEARS = 0.01;
/** A window that changed size moves the reader only when their place is further off than this, in pixels. */
const PLACE_KEPT_WITHIN_PX = 2;
/** Trail arrays are made for this many objects above the observer, and grow by half when that is too few. */
const TRAIL_OBJECTS_AT_FIRST = 4096;
/** The trails come up over this long when they are drawn after there were none, in milliseconds. */
const TRAILS_FADE_MS = 600;
/** The address that opens on the dashboard, with the story skipped: `?view=dashboard`. */
const DIRECT_VIEW = 'dashboard';
/** The pinned labels fade in over this long with the picture: the `.pin` transition in `page.css`. */
const LABELS_FADE_MS = 1200;
/**
 * Between answers each point moves on along its own velocity. Without a new
 * answer (a tab that was hidden, a worker that stopped) it moves on for this
 * long at most, in milliseconds, and then holds: a straight line is a fair
 * stand-in for an orbit for seconds, not for minutes.
 */
const MAX_COAST_MS = 5000;

const byId = <T extends HTMLElement>(id: string): T => {
  const found = document.getElementById(id);
  if (found === null) throw new Error(`The page has no element "${id}"`);
  return found as T;
};

/** What a test may read. Present only when the address asks for it with `?probe`. */
interface Probe {
  /** True once a picture has been drawn with WebGL. */
  picture: boolean;
  /** True once the worker has answered with every object's place. */
  live: boolean;
  objects: number;
  /** Answers of the worker so far, and the last one's own figures. */
  frames: number;
  frameTimeMs: number;
  aboveCount: number;
  placedCount: number;
  /** Pictures drawn so far, and whether the opening move has ended. */
  pictures: number;
  settled: boolean;
  /** Line ends of the trails now drawn. */
  trailEnds: number;
  window: WindowCount | null;
  problems: string[];
  /** The second and third stops. */
  story: StoryProbe;
  /** True when the page was opened on the dashboard, with the story skipped. */
  direct: boolean;
  /** The dashboard, once its script has arrived and it has built itself. */
  dash: DashboardProbe | null;
  /** "Ask the catalogue", once its script has arrived, and how far the hand-over to it has gone. */
  ask: AskProbe | null;
  askHand: number;
  /** The marker of places: the current place and where each place rests. */
  chrome: ChromeProbe | null;
}

/** What a test may read of the story after the first screen. */
interface StoryProbe {
  /** True once the story's files have arrived, its words are written and they have come in. */
  ready: boolean;
  /** How far the story's words and colours have come in since they were written, 0 to 1. */
  arrived: number;
  /** The scroll position the picture shows, and whether it has caught up with the page's. */
  scrollPx: number;
  caught: boolean;
  /** The page's landmarks in pixels of scroll (see `storyLandmarksPx`). */
  landmarksPx: number[];
  /** Each stretch as scrolled, 0 to 1. */
  travel: number;
  leave: number;
  dial: number;
  turn: number;
  home: number;
  /** What the colour of a point means, as given to the picture. */
  look: { whose: number; history: number; junk: number; fresh: number; dialYear: number };
  /** How strongly each block of words is shown. */
  shows: WordShows;
  /**
   * The horizon ring's label at the dashboard: whether it is shown, and how far right of the
   * ring's own line it begins, in pixels. Null away from the dashboard.
   */
  ringLabel: { shown: boolean; fromRingPx: number } | null;
  /** The year on the dial. */
  year: number;
  /** The camera, whole: enough to work out where the picture draws any place. */
  pose: CameraPose;
  /** The counts behind the words, and the instant they are counted at. */
  numbers: {
    timeMs: number;
    drawn: number;
    working: number;
    starlink: number;
    junk: number;
    sinceYear: number;
    since: number;
    launchedBy: number[];
  } | null;
}

declare global {
  interface Window {
    __constellationProbe?: Probe;
  }
}

function start(): void {
  const root = document.documentElement;
  const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const elCount = byId('count');
  const elRule = byId('rule');
  const elClock = byId<HTMLTimeElement>('clock');
  const elPlace = byId('pin-place');
  const elRing = byId('pin-ring');
  const elCue = byId('cue');
  const elCredit = byId('credit');
  const stage = byId('stage');
  let observer: Observer = DEFAULT_OBSERVER;
  const direct = new URLSearchParams(window.location.search).get('view') === DIRECT_VIEW;
  if (direct) root.classList.add('is-direct');
  // The dashboard: its section, the mark where the way home ends, and the block it builds itself in.
  const elStopOverhead = byId('overhead');
  const elHomeMark = byId('m-home1');
  const elDash = byId('dash');
  // Ask the catalogue: its section, the mark where the hand-over to it ends, and the block it builds itself in.
  const elStopAsk = byId('ask');
  const elAskMark = byId('m-ask1');
  const elAsk = byId('ask-block');
  /** The story's sentences that are also questions, by the element that holds each. */
  const storySentenceIds: Partial<Record<QuestionId, string>> = {
    starlink_share: 's2',
    working_launched_since: 's3a',
    junk_share: 's3b',
  };
  // The second and third stops: their blocks, and each place a word or number is written.
  const elStopWhose = byId('whose');
  const elArrive = byId('arrive');
  const elStopHistory = byId('how');
  const elMarks = [byId('m-dial0'), byId('m-dial1'), byId('m-junk0'), byId('m-junk1')] as const;
  const elWhose = byId('whose-pinned');
  const elFill = byId('beat-fill');
  const elArrival = byId('fill-arrival');
  const elDialCount = byId('dial-count');
  const elJunk = byId('beat-junk');
  const elYear = byId('dial-year');
  const elYearCount = byId('year-count');
  const elYearBy = byId('year-by');
  const elCurveSvg = byId('curve-svg');
  const elCurveMark = byId('curve-mark');
  const elCurveClip = byId('curve-clip-rect');
  const elCurveValue = byId('curve-value');
  /** Writes a text only when it changed, so a figure that stands still costs nothing. */
  const put = (element: HTMLElement, text: string): void => {
    if (element.textContent !== text) element.textContent = text;
  };

  const probe: Probe = {
    picture: false,
    live: false,
    objects: 0,
    frames: 0,
    frameTimeMs: 0,
    aboveCount: 0,
    placedCount: 0,
    pictures: 0,
    settled: false,
    trailEnds: 0,
    window: null,
    problems: [],
    story: {
      ready: false,
      arrived: 0,
      scrollPx: 0,
      caught: true,
      landmarksPx: [],
      travel: 0,
      leave: 0,
      dial: 0,
      turn: 0,
      home: 0,
      look: { whose: 0, history: 0, junk: 0, fresh: 0, dialYear: 0 },
      shows: { cue: 1, whose: 0, fill: 0, arrival: 0, count: 1, junk: 0, dash: 0 },
      ringLabel: null,
      year: 0,
      pose: windowPose(STOP_ONE_VIEW),
      numbers: null,
    },
    direct,
    dash: null,
    ask: null,
    askHand: 0,
    chrome: null,
  };
  if (new URLSearchParams(window.location.search).has('probe')) window.__constellationProbe = probe;
  const problem = (what: string, error: unknown): void => {
    const message = error instanceof Error ? error.message : String(error);
    probe.problems.push(`${what}: ${message}`);
    console.error(`${what}: ${message}`);
  };

  // ---- words that need no data. The small line is written before anything slower is begun.
  elRule.textContent = ruleLine(MIN_ELEVATION_DEG, null);

  // ---- the picture
  let scene: GlobeScene | null = null;
  try {
    scene = createGlobeScene(byId<HTMLCanvasElement>('picture'));
  } catch (error) {
    problem('The picture cannot be drawn here', error);
    root.classList.add('no-picture');
  }

  /** The one small line: it speaks of lit points only where there is a picture to show them. */
  const smallLine = (): string =>
    scene === null
      ? ruleLineWithoutPicture(MIN_ELEVATION_DEG)
      : ruleLine(MIN_ELEVATION_DEG, probe.window);
  elRule.textContent = smallLine();
  const [ringFirst, ringSecond] = ringLabel(MIN_ELEVATION_DEG, HORIZON_RING.altitudeKm);
  byId('ring-rule').textContent = ringFirst;
  byId('ring-height').textContent = ringSecond;

  const ringAngleDeg = footprintAngleDeg(
    HORIZON_RING.altitudeKm,
    WGS84_SEMI_MAJOR_AXIS_KM,
    MIN_ELEVATION_DEG,
  );
  scene?.setSun(sunDirectionEcef(Date.now()));
  let observerAt = sceneFromGeodetic(observer.latitudeDeg, observer.longitudeDeg, 0);
  let ringLabelAt = observerAt;
  /** At the dashboard: the bearing at which the ring's label now stands. */
  let ringLabelBearingDeg: number = RING_LABEL_CLEAR.firstBearingDeg;
  /** True while the sky is observed from the page's own place: only then is its clock shown. */
  let observerIsHome = true;
  /** The first screen's window over the observer. */
  let firstView = STOP_ONE_VIEW;
  /** Everything of the picture that is placed by the observer: the mark, the ring, the two labels, the window. */
  const placeObserver = (): void => {
    scene?.setObserver(observer, ringAngleDeg);
    observerAt = sceneFromGeodetic(observer.latitudeDeg, observer.longitudeDeg, 0);
    const ringLabelPlace = destination(
      observer.latitudeDeg,
      observer.longitudeDeg,
      HORIZON_RING.labelBearingDeg,
      ringAngleDeg,
    );
    ringLabelAt = sceneFromGeodetic(ringLabelPlace.latitudeDeg, ringLabelPlace.longitudeDeg, 0);
    firstView = windowViewOver(STOP_ONE_VIEW, observer.latitudeDeg, observer.longitudeDeg);
  };
  placeObserver();

  /** The dashboard, once its script has arrived. */
  let dash: Dashboard | null = null;
  /** "Ask the catalogue", once its script has arrived. */
  let ask: Ask | null = null;
  /** True once that section has been told it is on its way into view. */
  let askReached = false;
  /** How far the hand-over to it has gone, and how strongly its block was last shown. */
  let askHand = 0;
  let askShown = -1;
  /** Every point's strength: less than 1 while the visitor has picked an object. */
  let dim = 1;
  /** True once the dashboard has been told it is on its way into view. */
  let dashReached = false;
  /** When the place observed from last changed: an answer asked for before then is another sky's. */
  let observerChangedAtMs = -Infinity;

  // ---- size: read when the window changes, never per frame
  let width = 1;
  let height = 1;
  const scroll = new ScrollDriver(window);
  let dirty = true;
  // The name and the marker of places. A place is gone to at once by putting the page and the picture there together.
  const chrome = mountChrome({
    direct,
    reducedMotion,
    jump: (positionPx) => {
      window.scrollTo(0, positionPx);
      scroll.jumpTo(window.scrollY);
      dirty = true;
    },
  });
  probe.chrome = chrome.probe;
  /** The foot of the page, once its script has arrived. */
  let foot: Foot | null = null;
  /** The questions' database, once it is built: the foot states it. */
  let askDatabase: QuestionsDatabase | null = null;
  const elFoot = byId('foot');
  /** The size of the curve's plot in CSS pixels, for the travelling marker. */
  let plotWidth = 1;
  let plotHeight = 1;
  let markerDirty = true;
  let landmarksPx: number[] = [];
  /** The scroll position at which the dashboard's rest ends and its block begins to scroll away. */
  let dashRestEndPx = Infinity;
  let sizeWas = '';
  /**
   * Reads the layout: the window's size and where each stretch of scroll
   * begins and ends, from the marks the style sheet places. When the window
   * changed size while the reader was part-way down, the page is scrolled to
   * the same place in the story, not left at the same pixel.
   */
  const measure = (): void => {
    const before = landmarksPx.length > 0 ? placeOf(landmarksPx, scroll.targetPx) : null;
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    scene?.resize(width, height, Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    const historyTop = elStopHistory.offsetTop;
    const overheadTop = elStopOverhead.offsetTop;
    const marks = {
      travelEndPx: Math.max(1, elStopWhose.offsetTop + elArrive.offsetTop),
      leaveStartPx: historyTop,
      dialStartPx: historyTop + elMarks[0].offsetTop,
      dialEndPx: historyTop + elMarks[1].offsetTop,
      turnStartPx: historyTop + elMarks[2].offsetTop,
      turnEndPx: historyTop + elMarks[3].offsetTop,
      homeStartPx: overheadTop,
      homeEndPx: overheadTop + elHomeMark.offsetTop,
      endPx: Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
    };
    // On the direct address the story is not on the page: there is nothing to measure or to keep a place in.
    scroll.setSegments([
      ...(direct ? [] : storySegments(marks)),
      askSegment(elStopAsk.offsetTop, elAskMark.offsetTop),
    ]);
    landmarksPx = direct ? [] : storyLandmarksPx(marks);
    probe.story.landmarksPx = landmarksPx;
    dashRestEndPx = overheadTop + elStopOverhead.offsetHeight - height;
    chrome.measure(marks);
    plotWidth = Math.max(1, elCurveSvg.clientWidth);
    plotHeight = Math.max(1, elCurveSvg.clientHeight);
    dash?.resize(width, height);
    const size = `${String(width)}x${String(height)}`;
    if (before !== null && sizeWas !== size && (before.stretch > 0 || before.share > 0)) {
      const kept = pixelOf(landmarksPx, before);
      if (Math.abs(kept - window.scrollY) > PLACE_KEPT_WITHIN_PX) {
        window.scrollTo(0, kept);
        scroll.jumpTo(window.scrollY);
      }
    }
    sizeWas = size;
    dirty = true;
    markerDirty = true;
  };
  measure();
  // The foot takes its room when it is written: the page's end is measured again then.
  const sizes = new ResizeObserver(measure);
  sizes.observe(stage);
  sizes.observe(elFoot);
  reducedMotion.addEventListener('change', () => {
    dirty = true;
  });

  // ---- the story after the first screen: what its files say, and the counts of this second
  let story: {
    readonly attributes: StoryAttributes;
    readonly history: YearlyHistory;
    readonly catalogueDay: string;
  } | null = null;
  let counts: DrawnCounts | null = null;
  /** What the foot takes from the manifest: its counts and its three dates as written days. */
  let footDays: Pick<
    Parameters<Foot['write']>[0],
    'counts' | 'cities' | 'catalogueDay' | 'lastLaunchDay' | 'dataDay'
  > | null = null;
  let footAbove: typeof import('./chrome/foot.ts').aboveNow | null = null;
  /** When the story's words were first written: they and their colours come in from then. */
  let toldAtMs: number | null = null;
  let shownYear = -1;
  let yearDirty = true;
  /** Where the marker stands on the curve, in years after the first. */
  let markerAt = 0;
  const shown: Record<keyof WordShows, number> = {
    cue: -1,
    whose: -1,
    fill: -1,
    arrival: -1,
    count: -1,
    junk: -1,
    dash: -1,
  };
  const fade = (element: HTMLElement, key: keyof WordShows, value: number): void => {
    if (shown[key] === value) return;
    shown[key] = value;
    element.style.opacity = String(value);
  };

  // ---- the frame
  let pose: CameraPose = windowPose(firstView, openingHeightFactor(0, reducedMotion.matches));
  let projector: Projector = projectorFor(pose, width, height);
  /** The canvas is on screen: the Earth, with or without its pictures. */
  let stageUp = false;
  /** When the opening move began: with the first points, so that the move carries them. */
  let moveStartedAtMs: number | null = null;
  /** When trails were drawn after there were none. */
  let trailsShownAtMs: number | null = null;
  let lastTickMs = performance.now();
  let lastSecond = -1;
  /** The observer's own time of day, as hours from UTC: Penang's, or a visitor's as their browser has it. */
  let clockOffsetHours = PENANG_UTC_OFFSET_HOURS;
  let travel = 0;
  /** How far the camera has come home to the first window, 0 to 1. */
  let homeShare = direct ? 1 : 0;
  const point = { x: 0, y: 0, visible: false };
  const pin = (element: HTMLElement, at: readonly [number, number, number], dx: number): void => {
    projectPoint(projector, at[0], at[1], at[2], point);
    if (point.visible) {
      element.style.transform = `translate(${String(Math.round(point.x + dx))}px, ${String(Math.round(point.y))}px)`;
    }
    element.classList.toggle('is-off', !point.visible);
  };

  /**
   * Where the ring's point at a compass bearing is on screen: its x, or Infinity where it is
   * not seen. The point itself is left in `point`.
   */
  const ringEdgeX = (bearingDeg: number): number => {
    const place = destination(
      observer.latitudeDeg,
      observer.longitudeDeg,
      bearingDeg,
      ringAngleDeg,
    );
    const at = sceneFromGeodetic(place.latitudeDeg, place.longitudeDeg, 0);
    projectPoint(projector, at[0], at[1], at[2], point);
    return point.visible ? point.x : Infinity;
  };

  const tick = (tickMs: number): void => {
    requestAnimationFrame(tick);
    const dtS = Math.min(0.25, (tickMs - lastTickMs) / 1000);
    lastTickMs = tickMs;
    const nowMs = Date.now();

    if (scroll.step(dtS, reducedMotion.matches)) dirty = true;
    chrome.frame(scroll.shownPx);
    const elapsedS = moveStartedAtMs === null ? 0 : (tickMs - moveStartedAtMs) / 1000;
    const settled =
      stageUp &&
      (reducedMotion.matches || (moveStartedAtMs !== null && elapsedS >= OPENING.seconds));
    if (stageUp && !probe.settled) dirty = true;
    probe.settled = settled;
    const trailsIn =
      trailsShownAtMs === null
        ? 0
        : reducedMotion.matches
          ? 1
          : Math.min(1, (tickMs - trailsShownAtMs) / TRAILS_FADE_MS);
    if (trailsShownAtMs !== null && tickMs - trailsShownAtMs < 2 * TRAILS_FADE_MS) dirty = true;

    // From the second stop on the camera floats, for a visitor who allows motion.
    if (travel > 0 && !reducedMotion.matches) dirty = true;
    // The dashboard is alive every frame: what is pinned to the picture follows the moving points.
    if (dash !== null && homeShare > 0) dirty = true;
    // So is the whole Earth of the questions: it floats, and an answer's emphasis comes and goes.
    if (askHand > 0) dirty = true;
    const drawnMs =
      probe.frameTimeMs === 0 ? nowMs : Math.min(nowMs, probe.frameTimeMs + MAX_COAST_MS);

    if (dirty) {
      dirty = false;
      const reduced = reducedMotion.matches;
      const at: StoryScroll = direct
        ? STORY_COMPLETE
        : {
            travel: scroll.value('travel'),
            travelScrolled: scroll.scrolled('travel'),
            leave: scroll.value('leave'),
            dial: scroll.value('dial'),
            turn: scroll.value('turn'),
            home: scroll.value('home'),
          };
      travel = at.travel.eased;
      homeShare = at.home.eased;
      // The hand-over from the dashboard to the questions.
      const asked = askShares(scroll.value(ASK_SEGMENT).raw, reduced);
      askHand = asked.hand;
      probe.askHand = asked.hand;
      if (asked.hand > 0 && !askReached && ask !== null) {
        askReached = true;
        ask.reached();
      }
      if (homeShare > 0 && !dashReached && dash !== null) {
        dashReached = true;
        dash.reached();
      }
      const first = windowPose(firstView, openingHeightFactor(elapsedS, reduced));
      const wholeEarth = wholeEarthPose(
        observer.latitudeDeg,
        observer.longitudeDeg,
        cameraShares(at, reduced),
        reduced ? 0 : travel,
        tickMs / 1000,
      );
      // The way home: from the whole Earth back to the first window, as the dashboard holds it.
      // Without the dashboard's script the first window itself stands in.
      // At rest once the way home is complete: scrolling on within the dashboard's rest changes nothing.
      // And only while its block is still pinned: once the page scrolls on below it, the
      // dashboard is left, as it is left upwards, and what was picked is let go.
      const atRest = homeShare === 1 && scroll.shownPx <= dashRestEndPx + PLACE_KEPT_WITHIN_PX;
      // A reader who leaves the dashboard in one jump still leaves it: what was picked is let go.
      if (homeShare === 0 && dash?.probe.active === true) dash.pose(dtS, width / height, false);
      const home =
        homeShare === 0 ? null : (dash?.pose(dtS, width / height, atRest) ?? windowPose(firstView));
      const storyPose = blendPoses(first, wholeEarth, travel);
      pose = home === null ? storyPose : blendPoses(storyPose, home, homeShare);
      // Out to the whole Earth again, beside the questions.
      if (asked.camera > 0) {
        pose = blendPoses(
          pose,
          askPose(observer.latitudeDeg, observer.longitudeDeg, reduced ? 0 : 1, tickMs / 1000),
          asked.camera,
        );
      }
      projector = projectorFor(pose, width, height);
      // The ring, its label and the trails go with the travel and come back on the way home.
      const back = smoothBetween(HOME_RETURNS[0], HOME_RETURNS[1], homeShare);
      // At the questions they go with the camera's way out, not with the points' change of meaning.
      const leaving =
        Math.max(1 - smoothBetween(0, LEAVING_DONE, travel), back) * (1 - asked.leaves);
      // Without the story's files the colours keep the first screen's meaning: nothing is lit by a year it does not have.
      const colours = colourLook(at, reduced);
      const reading =
        story === null
          ? null
          : dialReading(at.dial.raw, story.history.firstYear, story.history.lastYear);
      // The story comes in over a moment when it arrives after the reader, and at once with reduced motion.
      const arrived =
        toldAtMs === null
          ? 0
          : reduced
            ? 1
            : smoothBetween(0, 1, (tickMs - toldAtMs) / STORY_ARRIVES_MS);
      if (toldAtMs !== null && arrived < 1) dirty = true;
      const look = {
        whose: colours.whose * arrived,
        history: colours.history * arrived,
        junk: colours.junk,
        fresh: colours.fresh,
        dialYear: reading?.yearExact ?? 0,
      };
      const answered = ask?.emphasis(dtS) ?? NO_EMPHASIS;
      scene?.setLook({
        ring: leaving,
        trails: leaving * trailsIn,
        atmosphereIntensity:
          ATMOSPHERE.intensityWindow +
          (ATMOSPHERE.intensityWholeEarth - ATMOSPHERE.intensityWindow) *
            smoothBetween(AIR_STEPS_BACK[0], AIR_STEPS_BACK[1], travel) *
            (1 - back * (1 - asked.leaves)),
        ...look,
        yearFade: !reduced,
        dim,
        // The dust, the ring and the trails take the dashboard's quieter values as they return.
        dashboard: back,
        // The questions: every point dust, an answer's objects lit.
        ask: asked.look,
        emphasisDim: answered.dim,
        emphasisPulse: answered.pulse,
      });
      // The words: each block only fades, and none is shown before its numbers exist.
      const shows = wordShows(
        at,
        story === null ? 1 : lastYearFrom(story.history.firstYear, story.history.lastYear),
      );
      const told = Math.round(arrived * 100) / 100;
      fade(elCue, 'cue', shows.cue);
      fade(elWhose, 'whose', shows.whose * told);
      fade(elFill, 'fill', shows.fill * told);
      fade(elArrival, 'arrival', shows.arrival);
      fade(elDialCount, 'count', shows.count);
      fade(elJunk, 'junk', shows.junk * told);
      // The dashboard's words go as the questions arrive.
      const dashShow = Math.round(shows.dash * asked.dashboardKeeps * 100) / 100;
      fade(elDash, 'dash', dashShow);
      if (askShown !== asked.show) {
        askShown = asked.show;
        elAsk.style.opacity = String(asked.show);
      }
      ask?.setShown(asked.show);
      elRing.classList.toggle('is-inside', homeShare > 0.5);
      dash?.draw(projector, drawnMs, tickMs, dashShow);
      if (reading !== null && reading.year !== shownYear) {
        shownYear = reading.year;
        yearDirty = true;
      }
      const seen = probe.story;
      seen.scrollPx = scroll.shownPx;
      seen.caught = scroll.shownPx === scroll.targetPx;
      seen.travel = at.travel.raw;
      seen.leave = at.leave.raw;
      seen.dial = at.dial.raw;
      seen.turn = at.turn.raw;
      seen.home = at.home.raw;
      seen.look = look;
      seen.shows = shows;
      seen.arrived = arrived;
      seen.ready = arrived === 1;
      seen.year = reading?.year ?? 0;
      seen.pose = pose;
      pin(elPlace, observerAt, OBSERVER_MARKER.labelOffsetPx);
      const placeSeen = point.visible;
      const placeX = point.x;
      const placeY = point.y;
      if (homeShare > 0.5) {
        // At the dashboard the view can be turned or far out. The label stands just inside the
        // ring at the ring's leftmost point on screen, level with it; which compass bearing
        // that is depends on the view.
        let pick = ringLabelBearingDeg;
        let best = ringEdgeX(pick) - RING_LABEL_CLEAR.searchKeepPx;
        for (let bearing = 0; bearing < 360; bearing += RING_LABEL_CLEAR.searchStepDeg) {
          const x = ringEdgeX(bearing);
          if (x < best) {
            best = x;
            pick = bearing;
          }
        }
        ringLabelBearingDeg = pick;
        const ringX = ringEdgeX(pick);
        const ringY = point.y;
        // It begins a little inside the ring, and never on the notes in the left margin.
        const inside = HORIZON_RING.labelOffsetPx + RING_LABEL_CLEAR.insidePx;
        const left = Math.max(
          ringX + inside,
          (dash?.notesEndPx ?? 0) + RING_LABEL_CLEAR.fromNotesPx,
        );
        const fromPlace = placeSeen ? Math.hypot(ringX - placeX, ringY - placeY) : Infinity;
        // It gives way to the words above and at the foot and to the place's own label, and it
        // is not shown where keeping clear of the notes would take it away from the ring's line.
        const shownHere =
          Number.isFinite(ringX) &&
          left - ringX <= RING_LABEL_CLEAR.maxFromRingPx &&
          !(left < width * RING_LABEL_CLEAR.left && ringY < height * RING_LABEL_CLEAR.top) &&
          ringY <= height * RING_LABEL_CLEAR.bottom &&
          fromPlace >= RING_LABEL_CLEAR.fromPlacePx;
        elRing.classList.toggle('is-off', !shownHere);
        if (shownHere) {
          elRing.style.transform = `translate(${String(Math.round(left - RING_LABEL_CLEAR.insidePx))}px, ${String(Math.round(ringY))}px)`;
        }
        seen.ringLabel = { shown: shownHere, fromRingPx: left - ringX };
        // From far out the ring is a few pixels across: the place's name would lie on the
        // objects in it. And a turned view can put the place under the notes: its name steps out.
        if (
          // (Not at the questions: the ring is gone there, and the name stands by its mark.)
          (fromPlace < RING_LABEL_CLEAR.nameFromRingPx && asked.look < 0.5) ||
          (placeSeen && placeX < (dash?.notesEndPx ?? 0) + RING_LABEL_CLEAR.fromNotesPx)
        ) {
          elPlace.classList.add('is-off');
        }
      } else {
        pin(elRing, ringLabelAt, HORIZON_RING.labelOffsetPx);
        seen.ringLabel = null;
      }
      elRing.style.setProperty('--show', String(Math.round(leaving * 100) / 100));
      // The clock is the page's own place's: a visitor's label is the one word.
      elPlace.classList.toggle('has-clock', leaving > 0.5 && observerIsHome);
    }

    // ---- the dial's readout: the year, its count line, and the marker on the curve
    if (story !== null && counts !== null && shownYear >= 0) {
      const { history, catalogueDay } = story;
      const yearIndex = shownYear - history.firstYear;
      if (yearDirty) {
        yearDirty = false;
        put(elYear, String(shownYear));
        put(elYearCount, yearCountLine(counts.launchedBy[yearIndex] ?? 0, counts.drawn));
        put(elYearBy, yearByLine(shownYear, history.lastYear, catalogueDay));
        put(elCurveValue, formatCount(history.inOrbit[yearIndex] ?? 0));
      }
      if (markerAt !== yearIndex) {
        // The marker goes to its year quickly but not at once; with reduced motion, at once.
        const next = reducedMotion.matches
          ? yearIndex
          : markerAt + (yearIndex - markerAt) * (1 - Math.exp(-dtS * MARKER_FOLLOW_RATE));
        markerAt = Math.abs(yearIndex - next) < MARKER_SNAP_YEARS ? yearIndex : next;
        markerDirty = true;
      }
      if (markerDirty) {
        markerDirty = false;
        const place = markerPlace(markerAt, history.inOrbit);
        const x = Math.round(place.xShare * plotWidth * 10) / 10;
        const y = Math.round(place.yShare * plotHeight * 10) / 10;
        elCurveMark.style.transform = `translate(${String(x)}px, ${String(y)}px)`;
        elCurveClip.setAttribute('width', (place.xShare * CURVE_BOX.width).toFixed(1));
        elCurveMark.classList.toggle('is-early', place.early);
        elCurveMark.classList.toggle('is-high', place.high);
      }
    }

    const second = Math.floor(nowMs / 1000);
    if (second !== lastSecond) {
      lastSecond = second;
      elClock.textContent = formatClock(nowMs, clockOffsetHours);
      elClock.dateTime = new Date(second * 1000).toISOString();
      scene?.setSun(sunDirectionEcef(nowMs));
    }

    if (scene !== null) {
      scene.render(pose, drawnMs);
      probe.pictures++;
    }
  };
  requestAnimationFrame(tick);

  /** The canvas is on screen: it and the labels fade in. Without WebGL there is no stage. */
  const stageIsUp = (): void => {
    if (stageUp || scene === null) return;
    stageUp = true;
    probe.picture = true;
    root.classList.add('has-stage');
    dirty = true;
    // Once the labels have faded in, the ring's label follows the scroll with no delay.
    window.setTimeout(
      () => {
        root.classList.add('labels-in');
      },
      reducedMotion.matches ? 0 : LABELS_FADE_MS,
    );
  };
  /** The opening move begins, once. */
  const startMove = (): void => {
    if (moveStartedAtMs !== null) return;
    moveStartedAtMs = performance.now();
    dirty = true;
  };

  // ---- the largest file the first picture waits for is asked for at once, beside the small
  // pictures of the Earth, so the connection is never idle between the two.
  const elementColumns = fetchElementColumns();
  elementColumns.catch(() => undefined);

  // ---- the Earth: small pictures first, the large ones once the points are moving
  const earth = async (size: number): Promise<void> => {
    const [day, night] = await Promise.all([
      fetchEarthImage(`day-${String(size)}.jpg`),
      fetchEarthImage(`night-${String(size)}.jpg`),
    ]);
    if (scene === null) return;
    scene.setEarthImages(day, night);
    // Only now is the Earth drawn from its pictures: the class says exactly that.
    root.classList.add('has-picture');
  };
  earth(1024)
    .catch((error: unknown) => {
      problem('The pictures of the Earth did not arrive', error);
    })
    .finally(stageIsUp);

  /** The large pictures replace the small ones. Without them the Earth keeps the small ones. */
  const largerPictures = (): void => {
    if (scene === null) return;
    earth(4096).catch((error: unknown) => {
      problem('The larger pictures of the Earth did not arrive', error);
    });
  };

  // ---- the credit
  const meta = fetchMeta();
  meta
    .then((manifest) => {
      const retrievedMs = parseUtcTimestamp(manifest.elements_retrieved_utc);
      if (retrievedMs === null) throw new Error('The manifest carries no date for its data');
      elCredit.textContent = dataCredit(retrievedMs);
    })
    .catch((error: unknown) => {
      problem('The manifest did not arrive', error);
    });

  // ---- the objects
  const history = new TrailHistory(TRAILS.seconds, TRAILS.segments);
  let trailBuffers: TrailBuffers = allocateTrailBuffers(TRAIL_OBJECTS_AT_FIRST, TRAILS.segments);
  let lastFrame: FrameResponse | null = null;
  let fillingPast = false;

  /**
   * The objects could not be computed: the sentence stands without its number
   * and the small line says so. The Earth still settles in. Shown once, and
   * never after a first answer has been drawn.
   */
  const withoutObjects = (what: string, error: unknown): void => {
    problem(what, error);
    if (probe.live || root.classList.contains('no-objects')) return;
    root.classList.add('no-objects');
    elCount.removeAttribute('aria-busy');
    elRule.textContent = noObjectsLine();
    startMove();
    largerPictures();
  };

  const countWindow = (frame: FrameResponse): WindowCount => {
    let outside = 0;
    let higher = 0;
    for (let i = 0; i < frame.above.length; i++) {
      if (frame.above[i] !== 1) continue;
      const at = sceneFromEcefKm(
        frame.positionsEcefKm[i * 3] ?? Number.NaN,
        frame.positionsEcefKm[i * 3 + 1] ?? Number.NaN,
        frame.positionsEcefKm[i * 3 + 2] ?? Number.NaN,
      );
      if (projectPoint(projector, at[0], at[1], at[2], point).visible) continue;
      outside++;
      if ((frame.altitudeKm[i] ?? 0) > STOP_ONE_VIEW.position.heightKm) higher++;
    }
    return { above: frame.aboveCount, outside, higher };
  };

  const drawTrails = (frame: FrameResponse): void => {
    if (scene === null) return;
    const needed = frame.aboveCount;
    if (needed > trailCapacity(trailBuffers, TRAILS.segments)) {
      trailBuffers = allocateTrailBuffers(Math.ceil(needed * 1.5), TRAILS.segments);
    }
    const ends = packTrails(history.samples, frame, TRAILS.seconds, trailBuffers);
    scene.setTrails(trailBuffers, ends, frame.timeMs);
    probe.trailEnds = ends;
    if (ends === 0) trailsShownAtMs = null;
    else trailsShownAtMs ??= performance.now();
  };

  /**
   * The trails: where the objects really were, at equal steps back from
   * `fromMs`. Asked of the worker right after the first answer, and again
   * whenever the answers stopped for longer than a trail can bridge. They need
   * nothing but the worker, so they wait for no download.
   */
  const fillPast = (orbit: OrbitClient, fromMs: number): void => {
    if (fillingPast) return;
    fillingPast = true;
    (async (): Promise<void> => {
      for (const timeMs of history.pastTimes(fromMs).reverse()) {
        const past = await orbit.frame(timeMs);
        history.offer({ timeMs: past.timeMs, positionsEcefKm: past.positionsEcefKm });
      }
    })()
      .catch((error: unknown) => {
        problem('The trails could not be computed', error);
      })
      .finally(() => {
        fillingPast = false;
        if (lastFrame !== null) drawTrails(lastFrame);
      });
  };

  /**
   * The counts of the second and third stops, from the objects placed at this
   * answer, and every word that depends on them.
   */
  const tell = (frame: FrameResponse): void => {
    if (story === null) return;
    const { attributes, history } = story;
    const now = countDrawn(
      frame.placed,
      attributes.groups,
      attributes.junk,
      attributes.launchYears,
      history.firstYear,
      history.lastYear,
    );
    const rule = sinceYear(now.workingByYear, history.firstYear);
    put(byId('whose-fraction'), now.working > 0 ? whoseOpening(now.starlink, now.working) : '');
    put(byId('whose-net'), formatCount(now.starlink));
    put(byId('whose-other'), formatCount(now.working - now.starlink));
    put(byId('whose-rest'), formatCount(now.drawn - now.working));
    put(byId('fill-fraction'), rule === null ? '' : sinceOpening(rule));
    put(byId('fill-since'), rule === null ? '' : String(rule.year));
    put(byId('junk-drawn'), formatCount(now.junk));
    put(byId('junk-other'), formatCount(now.drawn - now.junk));
    // The story's sentences are also the questions' buttons: they follow the numbers.
    ask?.labels();
    counts = now;
    // Only now, with every number written, are the blocks given to the reader.
    if (toldAtMs === null) {
      toldAtMs = performance.now();
      elWhose.hidden = false;
      elFill.hidden = false;
      elJunk.hidden = false;
    }
    yearDirty = true;
    dirty = true;
    // The foot states the same counts, the second they are counted.
    if (foot !== null && footDays !== null) {
      foot.write({
        ...footDays,
        now,
        inFile: frame.placed.length,
        since: rule,
        lastYear: history.lastYear,
        minElevationDeg: MIN_ELEVATION_DEG,
        ringAltitudeKm: HORIZON_RING.altitudeKm,
        intervalMs: FRAME_INTERVAL_MS,
        tickerMinGapMs: TICKER_MIN_GAP_MS,
        where: observerIsHome ? 'home' : 'visitor',
        above:
          footAbove === null ? null : footAbove(frame.above, frame.altitudeKm, frame.aboveCount),
        hasPicture: scene !== null,
      });
    }
    probe.story.numbers = {
      timeMs: frame.timeMs,
      drawn: now.drawn,
      working: now.working,
      starlink: now.starlink,
      junk: now.junk,
      sinceYear: rule?.year ?? 0,
      since: rule?.since ?? 0,
      launchedBy: Array.from(now.launchedBy),
    };
  };

  const show = (orbit: OrbitClient, frame: FrameResponse): void => {
    scene?.setFrame(frame);
    tell(frame);
    dash?.frame(frame);
    elCount.textContent = formatCount(frame.aboveCount);
    elCount.removeAttribute('aria-busy');
    // The picture is counted only while it is the first screen's own window, at rest.
    if (scene !== null && probe.settled && travel === 0) probe.window = countWindow(frame);
    elRule.textContent = smallLine();
    // After a pause longer than a trail can bridge, the old past is not this instant's past.
    if (history.hasGapBefore(frame.timeMs)) history.clear();
    const startsHistory = history.samples.length === 0;
    // While the past is being asked for, no half-made trail is drawn.
    if (!fillingPast && !startsHistory) drawTrails(frame);
    history.offer({ timeMs: frame.timeMs, positionsEcefKm: frame.positionsEcefKm });
    lastFrame = frame;
    if (startsHistory) {
      if (scene !== null) {
        scene.setTrails(trailBuffers, 0, frame.timeMs);
        probe.trailEnds = 0;
        trailsShownAtMs = null;
      }
      fillPast(orbit, frame.timeMs);
    }
    probe.frames++;
    probe.frameTimeMs = frame.timeMs;
    probe.aboveCount = frame.aboveCount;
    probe.placedCount = frame.placedCount;
    if (!probe.live) {
      probe.live = true;
      root.classList.add('is-live');
    }
  };

  /** Asks the worker for an answer at once; set when the worker is answering. */
  let askNow: () => void = () => undefined;

  /**
   * Changes the place the sky is observed from, everywhere at once: the
   * worker, the mark and the ring, the window, the label and the first
   * screen's sentence. The next answer is asked for at once.
   */
  const observe =
    (orbit: OrbitClient) =>
    (next: Observer, label: string, above: string, utcOffsetHours: number): void => {
      if (!isValidObserver(next)) return;
      observer = next;
      observerIsHome =
        next.latitudeDeg === DEFAULT_OBSERVER.latitudeDeg &&
        next.longitudeDeg === DEFAULT_OBSERVER.longitudeDeg;
      ringLabelBearingDeg = RING_LABEL_CLEAR.firstBearingDeg;
      clockOffsetHours = utcOffsetHours;
      lastSecond = -1;
      orbit.setObserver(next);
      observerChangedAtMs = performance.now();
      placeObserver();
      put(byId('pin-name'), label);
      put(byId('where'), above);
      probe.window = null;
      history.clear();
      dirty = true;
      askNow();
    };

  /** The first picture's own steps. Whatever fails here leaves the page without objects. */
  const live = async (orbit: OrbitClient): Promise<Uint32Array> => {
    const loaded = await orbit.loadColumns(await elementColumns);
    probe.objects = loaded.noradIds.length;
    scene?.setObjectCount(loaded.noradIds.length);
    show(orbit, await orbit.frame(Date.now()));
    stageIsUp();
    startMove();

    // From here on, one answer a second. A request is not sent while one is waiting,
    // nor while nobody is looking; when the page is looked at again, at once.
    const ask = (): void => {
      if (orbit.failed) {
        window.clearInterval(timer);
        return;
      }
      if (orbit.pending > 0 || document.hidden) return;
      const askedAtMs = performance.now();
      orbit
        .frame(Date.now())
        .then((frame) => {
          // An answer asked for before the observer changed is the old place's sky.
          if (askedAtMs >= observerChangedAtMs) show(orbit, frame);
        })
        .catch((error: unknown) => {
          problem('The orbit worker did not answer', error);
        });
    };
    const timer = window.setInterval(ask, FRAME_INTERVAL_MS);
    document.addEventListener('visibilitychange', ask);
    askNow = ask;
    return loaded.noradIds;
  };

  /**
   * What the first picture does not wait for. Each has its own outcome: without
   * the classes every point keeps the faintest tone, and without the larger
   * pictures the Earth keeps the small ones.
   */
  const afterFirstPicture = (orbit: OrbitClient, objectIds: Uint32Array): void => {
    let classCodes: Uint8Array = new Uint8Array(objectIds.length);
    const drawn = fetchDrawnCsv().then((text) => {
      const rows = parseDrawnCsv(text);
      classCodes = classesByObject(objectIds, rows, CLASS_CODE_BEFORE_KNOWN).classCodes;
      scene?.setClasses(classCodes);
      return rows;
    });
    // The second and third stops: what each object is, the yearly history and the manifest's counts.
    // Without the first of them the page has already said what is missing, once.
    Promise.all([drawn.catch(() => null), fetchHistoryCsv(), meta])
      .then(([rows, historyText, manifest]) => {
        if (rows === null) return;
        const history = parseHistoryCsv(historyText);
        const attributes = storyAttributesByObject(objectIds, rows, history.firstYear);
        scene?.setStoryAttributes(attributes.groups, attributes.launchYears, attributes.junk);
        byId('curve-all').setAttribute('d', curvePath(history.inOrbit));
        byId('curve-done').setAttribute('d', curvePath(history.inOrbit));
        const ticks = byId('curve-ticks');
        ticks.textContent = '';
        for (const tick of curveTicks(history.firstYear, history.lastYear)) {
          const label = document.createElement('span');
          label.className = tick.edge === 'inner' ? 'tick' : `tick tick--${tick.edge}`;
          label.style.left = `${String(tick.share * 100)}%`;
          label.textContent = String(tick.year);
          ticks.appendChild(label);
        }
        put(byId('curve-head'), CURVE_HEADING);
        put(byId('whose-how'), whoseSmallLine());
        const junk = catalogueJunk(manifest.counts);
        put(byId('junk-fraction'), junkOpening(junk));
        put(byId('junk-how'), junkSmallLine(junk));
        story = { attributes, history, catalogueDay: dayText(history.lastThroughDate) };
        if (lastFrame !== null) tell(lastFrame);
        dirty = true;
        // The foot: its script is asked for only now, like the dashboard's, and it is written from
        // the same manifest and the same counts as the screens above it.
        const retrievedMs = parseUtcTimestamp(manifest.elements_retrieved_utc);
        footDays = {
          counts: manifest.counts,
          cities: manifest.outputs['cities.csv']?.rows ?? 0,
          catalogueDay: dayText(history.lastThroughDate),
          lastLaunchDay: dayText(manifest.catalogue_dates.last_launch),
          dataDay: retrievedMs === null ? '' : formatUtcDate(retrievedMs),
        };
        // Ask the catalogue: its script, its style sheet and the database's own are asked for only
        // now. The database itself is built later still, when the reader reaches the section.
        const picture = scene;
        Promise.all([import('./ask/ask.ts'), import('./db/open-catalogue-db.ts')])
          .then(([module, database]) => {
            ask = module.mountAsk({
              container: elAsk,
              objectIds,
              openDb: database.openCatalogueDb,
              placed: () => lastFrame?.placed ?? null,
              storySentence: (id) => {
                const holder = storySentenceIds[id];
                if (holder === undefined || counts === null) return '';
                return (byId(holder).textContent ?? '').replace(/\s+/g, ' ').trim();
              },
              where: () => byId('where').textContent ?? '',
              intervalMs: FRAME_INTERVAL_MS,
              emphasise:
                picture === null
                  ? null
                  : (indices, style) => {
                      picture.setEmphasis(indices, style);
                      dirty = true;
                    },
              opened: (info) => {
                // The foot states the database it was told of, whichever of the two arrives first.
                askDatabase = {
                  engine: info.engine,
                  version: info.version,
                  catalogueRows: info.catalogueRows,
                };
                foot?.setDatabase(askDatabase);
              },
              reducedMotion,
              problem,
            });
            probe.ask = ask.probe;
            dirty = true;
          })
          .catch((error: unknown) => {
            problem('The questions could not be written', error);
          });
        import('./chrome/foot.ts')
          .then((module) => {
            footAbove = module.aboveNow;
            foot = module.mountFoot(elFoot, measure);
            if (askDatabase !== null) foot.setDatabase(askDatabase);
            if (lastFrame !== null) tell(lastFrame);
          })
          .catch((error: unknown) => {
            problem('The foot of the page could not be written', error);
          });
        // The dashboard: its script and its style sheet are asked for only now, after the first
        // picture and with what each object is in hand.
        return Promise.all([import('./dashboard/dashboard.ts'), elementColumns]).then(
          ([module, columns]) => {
            dash = module.mountDashboard({
              container: elDash,
              credit: elCredit,
              orbit,
              objectIds,
              elementColumns: columns,
              classCodes,
              groups: attributes.groups,
              launchYears: attributes.launchYears,
              reducedMotion,
              direct,
              setObserver: observe(orbit),
              setDim: (share) => {
                dim = share;
                dirty = true;
              },
              problem,
            });
            probe.dash = dash.probe;
            dash.resize(width, height);
            if (lastFrame !== null) dash.frame(lastFrame);
            if (direct) dash.reached();
            dirty = true;
          },
        );
      })
      .catch((error: unknown) => {
        problem('The later screens could not be written', error);
      });
    drawn.catch((error: unknown) => {
      problem('What each object is did not arrive', error);
    });
    largerPictures();
  };

  try {
    const worker = new Worker(new URL('./orbit/propagate.worker.ts', import.meta.url), {
      type: 'module',
    });
    const orbit = new OrbitClient(worker as unknown as OrbitPort);
    // A worker whose script does not load says so here, long before the element sets arrive.
    worker.addEventListener('error', (event) => {
      withoutObjects('The orbit worker stopped', event.message || 'its script did not load');
    });
    live(orbit).then(
      (objectIds) => {
        afterFirstPicture(orbit, objectIds);
      },
      (error: unknown) => {
        withoutObjects('The objects could not be computed', error);
      },
    );
  } catch (error) {
    withoutObjects('The orbit worker could not be started', error);
  }
}

start();
