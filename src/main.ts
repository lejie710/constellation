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
 * Everything that changes with time or scroll happens in one animation frame.
 */
import { WGS84_SEMI_MAJOR_AXIS_KM } from './core/geodesy.ts';
import {
  DEFAULT_OBSERVER,
  footprintAngleDeg,
  MIN_ELEVATION_DEG,
} from './core/observer-geometry.ts';
import { formatCount } from './core/phrases.ts';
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
import { parseUtcTimestamp } from './core/time.ts';
import { classesByObject, parseDrawnCsv } from './data/drawn-csv.ts';
import { OrbitClient, type FrameResponse, type OrbitPort } from './data/orbit-client.ts';
import {
  fetchDrawnCsv,
  fetchEarthImage,
  fetchElementColumns,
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
  abovePose,
  blendPoses,
  openingHeightFactor,
  sceneFromEcefKm,
  sceneFromGeodetic,
  windowPose,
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
  WHOLE_EARTH_VIEW,
} from './scene/constants.ts';
import { createGlobeScene, type GlobeScene } from './scene/globe-scene.ts';
import { destination, projectorFor, projectPoint, type Projector } from './scene/projection.ts';
import { ScrollDriver, smoothBetween } from './story/scroll-driver.ts';

/** The stretch of scroll that leaves the first screen, as a share of the window's height. */
const TRAVEL_SHARE_OF_HEIGHT = 0.85;
/** The ring, its label and the trails are gone by this share of that stretch, eased. */
const LEAVING_DONE = 0.4;
/** The air at the Earth's edge steps back between these shares of the stretch. */
const AIR_STEPS_BACK: readonly [number, number] = [0.3, 0.9];
/**
 * The cue at the foot of the first screen fades between these shares of the
 * stretch, taken as scrolled (not eased): it has done its work as soon as the
 * reader scrolls, and must not ride up across the picture.
 */
const CUE_GONE: readonly [number, number] = [0.02, 0.14];
/** Trail arrays are made for this many objects above the observer, and grow by half when that is too few. */
const TRAIL_OBJECTS_AT_FIRST = 4096;
/** The trails come up over this long when they are drawn after there were none, in milliseconds. */
const TRAILS_FADE_MS = 600;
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
  const observer = DEFAULT_OBSERVER;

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
  scene?.setObserver(observer, ringAngleDeg);
  scene?.setSun(sunDirectionEcef(Date.now()));
  const observerAt = sceneFromGeodetic(observer.latitudeDeg, observer.longitudeDeg, 0);
  const ringLabelPlace = destination(
    observer.latitudeDeg,
    observer.longitudeDeg,
    HORIZON_RING.labelBearingDeg,
    ringAngleDeg,
  );
  const ringLabelAt = sceneFromGeodetic(ringLabelPlace.latitudeDeg, ringLabelPlace.longitudeDeg, 0);

  // ---- size: read when the window changes, never per frame
  let width = 1;
  let height = 1;
  const scroll = new ScrollDriver(window);
  let dirty = true;
  const measure = (): void => {
    width = Math.max(1, stage.clientWidth);
    height = Math.max(1, stage.clientHeight);
    scene?.resize(width, height, Math.min(window.devicePixelRatio || 1, MAX_PIXEL_RATIO));
    scroll.setSegments([{ name: 'travel', startPx: 0, lengthPx: TRAVEL_SHARE_OF_HEIGHT * height }]);
    dirty = true;
  };
  measure();
  new ResizeObserver(measure).observe(stage);
  reducedMotion.addEventListener('change', () => {
    dirty = true;
  });

  // ---- the frame
  const wholeEarth = abovePose(
    observer.latitudeDeg,
    observer.longitudeDeg,
    WHOLE_EARTH_VIEW.distance,
    WHOLE_EARTH_VIEW.fovDeg,
    WHOLE_EARTH_VIEW.shiftX,
  );
  let pose: CameraPose = windowPose(STOP_ONE_VIEW, openingHeightFactor(0, reducedMotion.matches));
  let projector: Projector = projectorFor(pose, width, height);
  /** The canvas is on screen: the Earth, with or without its pictures. */
  let stageUp = false;
  /** When the opening move began: with the first points, so that the move carries them. */
  let moveStartedAtMs: number | null = null;
  /** When trails were drawn after there were none. */
  let trailsShownAtMs: number | null = null;
  let lastTickMs = performance.now();
  let lastSecond = -1;
  let travel = 0;
  const point = { x: 0, y: 0, visible: false };
  const pin = (element: HTMLElement, at: readonly [number, number, number], dx: number): void => {
    projectPoint(projector, at[0], at[1], at[2], point);
    if (point.visible) {
      element.style.transform = `translate(${String(Math.round(point.x + dx))}px, ${String(Math.round(point.y))}px)`;
    }
    element.classList.toggle('is-off', !point.visible);
  };

  const tick = (tickMs: number): void => {
    requestAnimationFrame(tick);
    const dtS = Math.min(0.25, (tickMs - lastTickMs) / 1000);
    lastTickMs = tickMs;
    const nowMs = Date.now();

    if (scroll.step(dtS, reducedMotion.matches)) dirty = true;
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

    if (dirty) {
      dirty = false;
      const travelNow = scroll.value('travel');
      travel = travelNow.eased;
      const first = windowPose(STOP_ONE_VIEW, openingHeightFactor(elapsedS, reducedMotion.matches));
      pose = blendPoses(first, wholeEarth, travel);
      projector = projectorFor(pose, width, height);
      const leaving = 1 - smoothBetween(0, LEAVING_DONE, travel);
      scene?.setLook({
        ring: leaving,
        trails: leaving * trailsIn,
        atmosphereIntensity:
          ATMOSPHERE.intensityWindow +
          (ATMOSPHERE.intensityWholeEarth - ATMOSPHERE.intensityWindow) *
            smoothBetween(AIR_STEPS_BACK[0], AIR_STEPS_BACK[1], travel),
      });
      pin(elPlace, observerAt, OBSERVER_MARKER.labelOffsetPx);
      pin(elRing, ringLabelAt, HORIZON_RING.labelOffsetPx);
      elRing.style.setProperty('--show', String(Math.round(leaving * 100) / 100));
      elPlace.classList.toggle('has-clock', leaving > 0.5);
      const cue = 1 - smoothBetween(CUE_GONE[0], CUE_GONE[1], travelNow.raw);
      elCue.style.opacity = String(Math.round(cue * 100) / 100);
    }

    const second = Math.floor(nowMs / 1000);
    if (second !== lastSecond) {
      lastSecond = second;
      elClock.textContent = formatClock(nowMs, PENANG_UTC_OFFSET_HOURS);
      elClock.dateTime = new Date(second * 1000).toISOString();
      scene?.setSun(sunDirectionEcef(nowMs));
    }

    if (scene !== null) {
      const answeredMs = probe.frameTimeMs;
      scene.render(pose, answeredMs === 0 ? nowMs : Math.min(nowMs, answeredMs + MAX_COAST_MS));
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
  fetchMeta()
    .then((meta) => {
      const retrievedMs = parseUtcTimestamp(meta.elements_retrieved_utc);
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

  const show = (orbit: OrbitClient, frame: FrameResponse): void => {
    scene?.setFrame(frame);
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
      orbit
        .frame(Date.now())
        .then((frame) => {
          show(orbit, frame);
        })
        .catch((error: unknown) => {
          problem('The orbit worker did not answer', error);
        });
    };
    const timer = window.setInterval(ask, FRAME_INTERVAL_MS);
    document.addEventListener('visibilitychange', ask);
    return loaded.noradIds;
  };

  /**
   * What the first picture does not wait for. Each has its own outcome: without
   * the classes every point keeps the faintest tone, and without the larger
   * pictures the Earth keeps the small ones.
   */
  const afterFirstPicture = (objectIds: Uint32Array): void => {
    fetchDrawnCsv()
      .then((text) => {
        const classes = classesByObject(objectIds, parseDrawnCsv(text), CLASS_CODE_BEFORE_KNOWN);
        scene?.setClasses(classes.classCodes);
      })
      .catch((error: unknown) => {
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
    live(orbit).then(afterFirstPicture, (error: unknown) => {
      withoutObjects('The objects could not be computed', error);
    });
  } catch (error) {
    withoutObjects('The orbit worker could not be started', error);
  }
}

start();
