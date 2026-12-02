/**
 * What an observer on the ground sees: where an object is in the observer's
 * sky, whether it counts as above the horizon, and when it crosses that line.
 *
 * Angles are in degrees. Elevation is 0 on the horizon and 90 straight up.
 * Azimuth is measured clockwise from north: 0 north, 90 east, 180 south,
 * 270 west.
 */
import { geodeticToEcef, RAD_PER_DEG, DEG_PER_RAD } from './geodesy.ts';
import type { Observer, Vector3 } from './types.ts';

/**
 * The place the page observes from until a visitor asks for their own:
 * George Town, Penang. Height 0 is the surface of the WGS 84 ellipsoid.
 */
export const DEFAULT_OBSERVER: Observer = Object.freeze({
  latitudeDeg: 5.4141,
  longitudeDeg: 100.3288,
  heightKm: 0,
});

/** The name the page gives {@link DEFAULT_OBSERVER}. */
export const DEFAULT_OBSERVER_NAME = 'George Town, Penang';

/**
 * The horizon rule. An object is "above" when its elevation is greater than
 * this many degrees. Ten degrees, not zero, because the lowest part of a real
 * sky is hidden by buildings, hills and haze.
 */
export const MIN_ELEVATION_DEG = 10;

/**
 * The horizon rule as a function: strictly greater than the minimum. An
 * elevation of exactly the minimum is not above, and neither is an elevation
 * that is not a number (an object that could not be placed).
 */
export function isAbove(elevationDeg: number, minElevationDeg = MIN_ELEVATION_DEG): boolean {
  return elevationDeg > minElevationDeg;
}

/** True when the values are a real place on the Earth: latitude -90 to 90, longitude -180 to 180. */
export function isValidObserver(observer: Observer): boolean {
  return (
    Number.isFinite(observer.latitudeDeg) &&
    Number.isFinite(observer.longitudeDeg) &&
    Number.isFinite(observer.heightKm) &&
    Math.abs(observer.latitudeDeg) <= 90 &&
    Math.abs(observer.longitudeDeg) <= 180
  );
}

/**
 * An observer with everything that does not change from one object to the
 * next already computed: the Earth-fixed position and the three unit vectors
 * of the local sky.
 */
export interface ObserverFrame {
  readonly observer: Observer;
  /** The observer's Earth-fixed position in kilometres. */
  readonly positionEcefKm: Vector3;
  /** Unit vector pointing east along the ground. */
  readonly east: Vector3;
  /** Unit vector pointing north along the ground. */
  readonly north: Vector3;
  /** Unit vector pointing straight up: the normal of the ellipsoid, not the line from the Earth's centre. */
  readonly up: Vector3;
}

/** Prepares an observer for {@link lookAngles}. Throws if the place is not on the Earth. */
export function observerFrame(observer: Observer): ObserverFrame {
  if (!isValidObserver(observer)) {
    throw new RangeError(
      `Not a place on the Earth: latitude ${String(observer.latitudeDeg)}, longitude ${String(observer.longitudeDeg)}, height ${String(observer.heightKm)}`,
    );
  }
  const latitude = observer.latitudeDeg * RAD_PER_DEG;
  const longitude = observer.longitudeDeg * RAD_PER_DEG;
  const sinLat = Math.sin(latitude);
  const cosLat = Math.cos(latitude);
  const sinLon = Math.sin(longitude);
  const cosLon = Math.cos(longitude);
  return {
    observer,
    positionEcefKm: geodeticToEcef(observer.latitudeDeg, observer.longitudeDeg, observer.heightKm),
    east: { x: -sinLon, y: cosLon, z: 0 },
    north: { x: -sinLat * cosLon, y: -sinLat * sinLon, z: cosLat },
    up: { x: cosLat * cosLon, y: cosLat * sinLon, z: sinLat },
  };
}

/** Where an object is in an observer's sky. */
export interface LookAngles {
  /** Angle above the horizon in degrees; negative below it. */
  readonly elevationDeg: number;
  /** Compass direction in degrees clockwise from north, 0 up to but not including 360. */
  readonly azimuthDeg: number;
  /** Straight-line distance from the observer in kilometres. */
  readonly rangeKm: number;
}

/**
 * Elevation, azimuth and range of an Earth-fixed point as seen by an observer.
 * No allowance is made for the bending of light by the air, which lifts an
 * object on the horizon by about half a degree and one at 10 degrees by
 * about a tenth of a degree.
 *
 * A point at the observer's own position has no direction: the angles are
 * then not numbers.
 */
export function lookAngles(frame: ObserverFrame, x: number, y: number, z: number): LookAngles {
  const dx = x - frame.positionEcefKm.x;
  const dy = y - frame.positionEcefKm.y;
  const dz = z - frame.positionEcefKm.z;
  const east = dx * frame.east.x + dy * frame.east.y + dz * frame.east.z;
  const north = dx * frame.north.x + dy * frame.north.y + dz * frame.north.z;
  const up = dx * frame.up.x + dy * frame.up.y + dz * frame.up.z;
  const rangeKm = Math.sqrt(dx * dx + dy * dy + dz * dz);
  if (rangeKm === 0) return { elevationDeg: NaN, azimuthDeg: NaN, rangeKm: 0 };
  const azimuth = Math.atan2(east, north) * DEG_PER_RAD;
  return {
    // The ratio can pass 1 by a rounding error when the object is straight up.
    elevationDeg: Math.asin(Math.max(-1, Math.min(1, up / rangeKm))) * DEG_PER_RAD,
    azimuthDeg: azimuth < 0 ? azimuth + 360 : azimuth,
    rangeKm,
  };
}

/** An object going from not above to above is a rise; from above to not above, a set. */
export type HorizonCrossing = 'rise' | 'set';

/**
 * Whether an object crossed the horizon rule between two updates, from its
 * elevation at the earlier one and at the later one. An object that could not
 * be placed at either update (elevation not a number) gives no crossing: a
 * gap in the data is not an event in the sky.
 */
export function horizonCrossing(
  earlierElevationDeg: number,
  laterElevationDeg: number,
  minElevationDeg = MIN_ELEVATION_DEG,
): HorizonCrossing | null {
  if (Number.isNaN(earlierElevationDeg) || Number.isNaN(laterElevationDeg)) return null;
  const was = isAbove(earlierElevationDeg, minElevationDeg);
  const is = isAbove(laterElevationDeg, minElevationDeg);
  if (was === is) return null;
  return is ? 'rise' : 'set';
}

const COMPASS_POINTS = [
  'N',
  'NNE',
  'NE',
  'ENE',
  'E',
  'ESE',
  'SE',
  'SSE',
  'S',
  'SSW',
  'SW',
  'WSW',
  'W',
  'WNW',
  'NW',
  'NNW',
] as const;

/** One of the sixteen compass points. */
export type CompassPoint = (typeof COMPASS_POINTS)[number];

/** The nearest of the sixteen compass points to an azimuth; each covers 22.5 degrees centred on its own direction. */
export function compassPoint(azimuthDeg: number): CompassPoint {
  if (!Number.isFinite(azimuthDeg)) {
    throw new RangeError(`An azimuth must be a number, got ${String(azimuthDeg)}`);
  }
  const wrapped = ((azimuthDeg % 360) + 360) % 360;
  return COMPASS_POINTS[Math.round(wrapped / 22.5) % 16] ?? 'N';
}

/**
 * The angle at the Earth's centre, in degrees, between an observer and the
 * point on the ground under an object at `altitudeKm` that the observer sees
 * exactly `minElevationDeg` up. On a sphere of the equatorial radius: this is
 * the radius of the ring the page draws round the observer, a drawing aid and
 * not a counting rule.
 */
export function footprintAngleDeg(
  altitudeKm: number,
  radiusKm: number,
  minElevationDeg = MIN_ELEVATION_DEG,
): number {
  const elevation = minElevationDeg * RAD_PER_DEG;
  return (
    (Math.acos((radiusKm * Math.cos(elevation)) / (radiusKm + altitudeKm)) - elevation) *
    DEG_PER_RAD
  );
}
