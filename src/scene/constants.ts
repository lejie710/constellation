/**
 * The settled values of the picture: every colour, size, angle and timing the
 * drawing uses, each named once. The look was settled as a whole; a change
 * here is a change of the design.
 */
import { WGS84_SEMI_MAJOR_AXIS_KM } from '../core/geodesy.ts';
import { DEFAULT_OBSERVER } from '../core/observer-geometry.ts';
import type { ObjectClass } from '../core/types.ts';

/** One unit of the scene is one equatorial radius of the Earth. */
export const SCENE_UNIT_KM = WGS84_SEMI_MAJOR_AXIS_KM;

/** The page's ground colour: space. Also the clear colour of the canvas. */
export const SPACE_COLOUR = '#010207';

/** Amber: an object above the observer. Used for nothing else. */
export const ABOVE_COLOUR = '#ffb24d';

/** A point of the picture: colour, opacity from 0 to 1, diameter in CSS pixels. */
export interface PointStyle {
  readonly colour: string;
  readonly opacity: number;
  readonly sizePx: number;
}

/** Diameter in CSS pixels of an object that is not above the observer. */
export const REST_POINT_SIZE_PX = 2.7;

/** The style of an object above the observer. */
export const ABOVE_POINT: PointStyle = { colour: ABOVE_COLOUR, opacity: 1, sizePx: 5.2 };

/**
 * The cold blue dust: every object that is not above the observer, by what
 * it is. Working satellites are a shade brighter than rocket bodies, and
 * those brighter than debris, so the dust has depth without a second colour.
 */
export const REST_POINT_BY_CLASS: Readonly<Record<ObjectClass, PointStyle>> = {
  payload_working: { colour: '#8cc4f2', opacity: 0.85, sizePx: REST_POINT_SIZE_PX },
  payload_not_working: { colour: '#8cc4f2', opacity: 0.85, sizePx: REST_POINT_SIZE_PX },
  payload_status_not_recorded: { colour: '#8cc4f2', opacity: 0.85, sizePx: REST_POINT_SIZE_PX },
  rocket_body: { colour: '#7d9cc0', opacity: 0.7, sizePx: REST_POINT_SIZE_PX },
  debris: { colour: '#6a7f9c', opacity: 0.6, sizePx: REST_POINT_SIZE_PX },
  unknown: { colour: '#6a7f9c', opacity: 0.6, sizePx: REST_POINT_SIZE_PX },
};

/**
 * The second stop: colour means whose. One style per value of `STORY_GROUP`:
 * Starlink in rose, the other working satellites in blue, everything else
 * receded to faint dust.
 */
export const WHOSE_POINTS: readonly [PointStyle, PointStyle, PointStyle] = [
  { colour: '#ff5c8a', opacity: 1, sizePx: 2.9 },
  { colour: '#7fb6ee', opacity: 0.9, sizePx: 2.8 },
  { colour: '#5d6f8a', opacity: 0.2, sizePx: 1.7 },
];

/** The year dial: one pale tone for every object launched by the dial's year. No categories. */
export const YEAR_LIT_POINT: PointStyle = { colour: '#ece8df', opacity: 0.8, sizePx: 2.3 };

/** How a point comes up on the year dial. */
export const YEAR_DIAL_POINTS = {
  /**
   * A point comes up over this much of the dial's year. The dial ends one year
   * past the last, so an object of the last year rests at ten elevenths of its
   * strength: the settled design's value, kept. With reduced motion it is a cut.
   */
  fadeYears: 1.1,
  /** A point just lit is larger and brighter from the first of these ages to the second, in years. */
  freshYears: [0.3, 2.4] as const,
  /** By this share larger, and by this share brighter, at its freshest. */
  freshSize: 0.7,
  freshOpacity: 0.5,
} as const;

/**
 * The junk: green is debris, rocket bodies and payloads recorded as not
 * working; everything else recedes. Index 0 is everything else, 1 is junk.
 */
export const JUNK_POINTS: readonly [PointStyle, PointStyle] = [
  { colour: '#5d6f8a', opacity: 0.24, sizePx: 1.7 },
  { colour: '#62e58c', opacity: 0.95, sizePx: 2.5 },
];

/** How soft a point is: 0 is a hard disc, 1 a glow that fades to its edge. */
export const POINT_GLOW = 0.75;

/** The Earth, drawn with the real line between day and night. */
export const EARTH = {
  /** Multiplier on the daytime picture: the lit side is kept dim so the points lead. */
  dayBrightness: 0.3,
  /** Multiplier on the night picture: the city lights. */
  nightBrightness: 1.9,
  /** 0 is grey, 1 the colours as photographed. */
  saturation: 0.55,
  /** How much the disc darkens towards its edge, 0 to 1, and the power of the falloff. */
  limbDarkening: 0.55,
  limbPower: 0.55,
  /**
   * The line of dusk: night where the cosine of the Sun's angle from the
   * vertical is below the first value, day above the second, blended between.
   */
  duskFrom: -0.12,
  duskTo: 0.14,
  /** Segments of the sphere round the equator and from pole to pole. */
  segmentsAround: 160,
  segmentsDown: 80,
  /** The colour of the sphere until its pictures have arrived, as red, green, blue from 0 to 255. */
  placeholderRgb: [4, 7, 14] as const,
} as const;

/** The thin blue line of air at the Earth's edge. */
export const ATMOSPHERE = {
  colour: '#5b9cff',
  /** Strength at the first screen, and when the whole Earth is shown later. */
  intensityWindow: 0.5,
  intensityWholeEarth: 0.15,
  power: 3.2,
  /** Radius of the shell the glow is drawn on, in Earth radii. */
  scale: 1.07,
} as const;

/** The ring round the observer: where the horizon rule falls for an object this high. */
export const HORIZON_RING = {
  altitudeKm: 550,
  colour: ABOVE_COLOUR,
  opacity: 0.85,
  /** Drawn just above the ground, in Earth radii, so the ground does not cut it. */
  radius: 1.002,
  segments: 256,
  /** Compass bearing from the observer at which the ring's label is pinned, in degrees. */
  labelBearingDeg: 262,
  /** The label ends this many CSS pixels left of that point. */
  labelOffsetPx: -12,
} as const;

/** The mark at the observer's place: a ring with a dot. */
export const OBSERVER_MARKER = {
  colour: '#fff3dc',
  sizePx: 20,
  /**
   * Its centre is lifted off the ground by this factor. The mark itself is not tested against
   * the ground: it is drawn whole, or not at all while its place is behind the Earth.
   */
  lift: 1.003,
  /** The place label starts this many CSS pixels right of the mark. */
  labelOffsetPx: 14,
} as const;

/** Trails: real past positions of the objects above the observer. */
export const TRAILS = {
  /** How far back a trail reaches, in seconds. */
  seconds: 80,
  /** Pieces in each trail; the past positions are this many equal steps apart. */
  segments: 10,
  opacity: 0.42,
} as const;

/** A place in space or on the ground, as the camera's views name it. */
export interface ViewPoint {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly heightKm: number;
}

/** A camera at one place looking at another: the view from a window in orbit. */
export interface WindowView {
  readonly position: ViewPoint;
  readonly target: ViewPoint;
  /** Vertical field of view in degrees. */
  readonly fovDeg: number;
}

/**
 * The first screen: a window in orbit south-west of Penang, looking north
 * across it.
 */
export const STOP_ONE_VIEW: WindowView = {
  position: { latitudeDeg: -17, longitudeDeg: 94.5, heightKm: 5600 },
  target: { latitudeDeg: 9.5, longitudeDeg: 103.5, heightKm: 0 },
  fovDeg: 38,
};

/**
 * The same window re-aimed for a tall frame (a phone held upright): the same
 * place in space, looking at ground a little north-east of the observer, with
 * a taller field of view, so that the ring round the observer fits the width
 * and the horizon crosses the upper part with open space above it for the
 * sentence.
 */
export const STOP_ONE_VIEW_PORTRAIT: WindowView = {
  position: STOP_ONE_VIEW.position,
  target: {
    latitudeDeg: DEFAULT_OBSERVER.latitudeDeg + 2.6,
    longitudeDeg: DEFAULT_OBSERVER.longitudeDeg + 0.9,
    heightKm: 0,
  },
  fovDeg: 68,
};

/**
 * In a tall frame the ring's label stands under the ring's lowest point on
 * screen: the compass bearings searched for it, in degrees, and how far
 * under that point the label begins, in CSS pixels.
 */
export const RING_LABEL_PORTRAIT = { fromDeg: 140, toDeg: 250, stepDeg: 5, belowPx: 10 } as const;

/**
 * The view the first stretch of scroll travels towards: the whole Earth with
 * the observer facing the viewer, to the right of the words.
 */
export const WHOLE_EARTH_VIEW = {
  /** Distance of the camera from the Earth's centre, in Earth radii, straight above the observer. */
  distance: 7.7,
  fovDeg: 19,
  /** The picture moves right by this share of its width. */
  shiftX: 0.195,
} as const;

/**
 * At rest on the whole Earth the camera floats a little about the point
 * above the observer. It is the camera that moves, never the Earth: every
 * point stays where the data puts it this second. Degrees and seconds.
 */
export const WHOLE_EARTH_FLOAT = {
  longitudeDeg: 1.6,
  longitudePeriodS: 44,
  latitudeDeg: 0.7,
  latitudePeriodS: 61,
} as const;

/** A step of the camera away from the point above the observer: degrees, and Earth radii further out. */
export interface CameraStep {
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly distance: number;
}

/**
 * The third stop keeps the whole-Earth view and travels slowly from it,
 * stretch by stretch; the steps add up. The Earth steps back to make room
 * for the dial, and the observer stays on the near side throughout.
 */
export const HISTORY_TRAVEL: Readonly<Record<'leave' | 'dial' | 'turn', CameraStep>> = {
  /** While the second stop's colours go out. */
  leave: { latitudeDeg: 5, longitudeDeg: -8, distance: 1.3 },
  /** Across the year dial. */
  dial: { latitudeDeg: 11, longitudeDeg: -16, distance: 0.4 },
  /** The turn to the junk. */
  turn: { latitudeDeg: 10, longitudeDeg: -18, distance: 0.4 },
};

/**
 * "Ask the catalogue": the whole Earth again, to the right of the questions,
 * so that an answer's objects can be seen wherever they are. Degrees north
 * and east of the observer, the camera's distance from the Earth's centre in
 * Earth radii, and the share of its width the picture moves right.
 */
export const ASK_VIEW = {
  latitudeDeg: 12,
  longitudeDeg: -24,
  distance: 9,
  fovDeg: 19,
  shiftX: 0.21,
} as const;

/**
 * The points of "Ask the catalogue". With no answer shown every point is
 * faint dust, as "everything else drawn" is in the story, so that any answer
 * is seen to light up.
 */
export const ASK_REST_POINT: PointStyle = { colour: '#6f819d', opacity: 0.34, sizePx: 1.8 };

/** How an answer's objects are drawn, and what the rest do meanwhile. */
export const ASK_ANSWER = {
  /** Diameter of an answer's point, in CSS pixels. */
  sizePx: 3.1,
  /** An answer of at most this many objects is drawn larger, so that a single object is found. */
  fewAtMost: 12,
  fewSizePx: 9,
  opacity: 0.95,
  /** Under an answer the dust's opacity is multiplied by this. */
  dimOthers: 0.42,
  /** How fast the dust goes to that strength and back, per second, and how near counts as there. */
  dimRate: 7,
  dimSnap: 0.004,
  /** As an answer arrives its points are larger by this share, which falls away at this rate per second. */
  pulseSize: 0.9,
  pulseRate: 1.6,
  /** Below this the pulse has ended. */
  pulseEnds: 0.01,
} as const;

/**
 * The colour an answer lights its objects in: a story sentence takes the
 * colour its stop gave those objects, a further question a warm white.
 */
export const ASK_COLOURS = {
  starlink_share: '#ff5c8a',
  working_launched_since: '#ece8df',
  junk_share: '#62e58c',
  further: '#fff1cf',
} as const;

/** The opening move: the camera settles in from further out, once. */
export const OPENING = {
  /** The camera starts at this multiple of its height above the ground. */
  startFactor: 1.7,
  /** Seconds the move takes. */
  seconds: 6,
  /** The power of the ease-out: 4 is a quartic, quick at first and long in settling. */
  easePower: 4,
} as const;

/** Near and far planes of the camera, in Earth radii. */
export const CAMERA_NEAR = 0.01;
export const CAMERA_FAR = 400;

/** Draw order: the Earth first, then the air, the ring, the trails, the points, the observer's mark. */
export const DRAW_ORDER = {
  earth: 0,
  atmosphere: 2,
  ring: 3,
  trails: 4,
  points: 5,
  marker: 6,
} as const;
