/**
 * The settled values of the picture: every colour, size, angle and timing the
 * drawing uses, each named once. The look was settled as a whole; a change
 * here is a change of the design.
 */
import { WGS84_SEMI_MAJOR_AXIS_KM } from '../core/geodesy.ts';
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

/** How soft a point is: 0 is a hard disc, 1 a glow that fades to its edge. */
export const POINT_GLOW = 0.75;

/** The canvas draws at most this many pixels for each CSS pixel. */
export const MAX_PIXEL_RATIO = 2;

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
  /** Lifted off the ground by this factor so the ground does not cut it. */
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

/**
 * How often the worker is asked where every object is, in milliseconds.
 * Between answers each point moves along its own velocity.
 */
export const FRAME_INTERVAL_MS = 1000;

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
