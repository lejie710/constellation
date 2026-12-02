import { describe, expect, it } from 'vitest';
import { geodeticToEcef, WGS84_SEMI_MAJOR_AXIS_KM } from './geodesy.ts';
import {
  compassPoint,
  DEFAULT_OBSERVER,
  footprintAngleDeg,
  horizonCrossing,
  isAbove,
  isValidObserver,
  lookAngles,
  MIN_ELEVATION_DEG,
  observerFrame,
} from './observer-geometry.ts';

/** A point `distanceKm` from the observer along a direction given by local east, north and up parts. */
function pointFrom(
  frame: ReturnType<typeof observerFrame>,
  east: number,
  north: number,
  up: number,
) {
  return {
    x: frame.positionEcefKm.x + east * frame.east.x + north * frame.north.x + up * frame.up.x,
    y: frame.positionEcefKm.y + east * frame.east.y + north * frame.north.y + up * frame.up.y,
    z: frame.positionEcefKm.z + east * frame.east.z + north * frame.north.z + up * frame.up.z,
  };
}

describe('the default observer', () => {
  it('is George Town, Penang, on the ellipsoid', () => {
    expect(DEFAULT_OBSERVER).toEqual({ latitudeDeg: 5.4141, longitudeDeg: 100.3288, heightKm: 0 });
    expect(Object.isFrozen(DEFAULT_OBSERVER)).toBe(true);
  });
});

describe('isAbove', () => {
  it('is true only for an elevation greater than ten degrees', () => {
    expect(MIN_ELEVATION_DEG).toBe(10);
    expect(isAbove(10.000001)).toBe(true);
    expect(isAbove(90)).toBe(true);
    expect(isAbove(10)).toBe(false);
    expect(isAbove(9.999999)).toBe(false);
    expect(isAbove(-30)).toBe(false);
  });

  it('is false for an object that could not be placed', () => {
    expect(isAbove(Number.NaN)).toBe(false);
  });
});

describe('lookAngles, on places given by latitude and longitude alone', () => {
  // These points are built by geodeticToEcef, never from the frame's own
  // east, north and up, so a mirrored or turned frame cannot agree with them.
  const { latitudeDeg, longitudeDeg } = DEFAULT_OBSERVER;
  const frame = observerFrame(DEFAULT_OBSERVER);
  const azimuthTo = (latitude: number, longitude: number): number => {
    const point = geodeticToEcef(latitude, longitude, 0);
    return lookAngles(frame, point.x, point.y, point.z).azimuthDeg;
  };
  /** Distance of an azimuth from a compass direction, the short way round, in degrees. */
  const awayFrom = (azimuthDeg: number, directionDeg: number): number =>
    Math.abs(((azimuthDeg - directionDeg + 540) % 360) - 180);

  it('sees a place one degree further north at azimuth 0, south at 180', () => {
    expect(awayFrom(azimuthTo(latitudeDeg + 1, longitudeDeg), 0)).toBeLessThan(1e-9);
    expect(awayFrom(azimuthTo(latitudeDeg - 1, longitudeDeg), 180)).toBeLessThan(1e-9);
  });

  it('sees a place one degree further east near azimuth 90, west near 270', () => {
    // Not exactly 90 and 270: a line of longitude one degree away curves towards the pole.
    expect(awayFrom(azimuthTo(latitudeDeg, longitudeDeg + 1), 90)).toBeLessThan(0.1);
    expect(awayFrom(azimuthTo(latitudeDeg, longitudeDeg - 1), 270)).toBeLessThan(0.1);
  });

  it('keeps north, east, south and west in that order in the southern and western hemispheres', () => {
    for (const place of [
      { latitudeDeg: -33.9, longitudeDeg: 18.4, heightKm: 0 },
      { latitudeDeg: 40.7, longitudeDeg: -74, heightKm: 0 },
      { latitudeDeg: -45, longitudeDeg: -170, heightKm: 0 },
    ]) {
      const there = observerFrame(place);
      const azimuth = (latitude: number, longitude: number): number => {
        const point = geodeticToEcef(latitude, longitude, 0);
        return lookAngles(there, point.x, point.y, point.z).azimuthDeg;
      };
      expect(awayFrom(azimuth(place.latitudeDeg + 1, place.longitudeDeg), 0)).toBeLessThan(1e-9);
      expect(awayFrom(azimuth(place.latitudeDeg, place.longitudeDeg + 1), 90)).toBeLessThan(1);
      expect(awayFrom(azimuth(place.latitudeDeg - 1, place.longitudeDeg), 180)).toBeLessThan(1e-9);
      expect(awayFrom(azimuth(place.latitudeDeg, place.longitudeDeg - 1), 270)).toBeLessThan(1);
    }
  });

  it('measures from the height of the observer, not from the ellipsoid', () => {
    // An observer 5 km up, directly below a point 400 km up: 395 km away, straight up.
    const high = observerFrame({ latitudeDeg, longitudeDeg, heightKm: 5 });
    const above = geodeticToEcef(latitudeDeg, longitudeDeg, 400);
    const look = lookAngles(high, above.x, above.y, above.z);
    expect(look.rangeKm).toBeCloseTo(395, 9);
    expect(look.elevationDeg).toBeCloseTo(90, 6);
    // And a point at the observer's own height one degree north is seen higher
    // from the ground than from 5 km up.
    const level = geodeticToEcef(latitudeDeg + 1, longitudeDeg, 5);
    const fromGround = lookAngles(frame, level.x, level.y, level.z).elevationDeg;
    const fromHigh = lookAngles(high, level.x, level.y, level.z).elevationDeg;
    expect(fromGround).toBeGreaterThan(fromHigh + 2);
    expect(fromHigh).toBeLessThan(0);
  });
});

describe('lookAngles', () => {
  const frame = observerFrame(DEFAULT_OBSERVER);

  it('sees a point straight up at 90 degrees and at its height', () => {
    const above = geodeticToEcef(5.4141, 100.3288, 400);
    const look = lookAngles(frame, above.x, above.y, above.z);
    expect(look.elevationDeg).toBeCloseTo(90, 6);
    expect(look.rangeKm).toBeCloseTo(400, 9);
  });

  it('measures azimuth clockwise from north', () => {
    const cases: [number, number, number][] = [
      [0, 1, 0],
      [1, 0, 90],
      [0, -1, 180],
      [-1, 0, 270],
      [1, 1, 45],
    ];
    for (const [east, north, azimuth] of cases) {
      const p = pointFrom(frame, east * 100, north * 100, 10);
      const found = lookAngles(frame, p.x, p.y, p.z).azimuthDeg;
      expect(found).toBeGreaterThanOrEqual(0);
      expect(found).toBeLessThan(360);
      // Compared round the circle: just west of north is just under 360.
      expect(Math.abs(((found - azimuth + 540) % 360) - 180)).toBeLessThan(1e-9);
    }
  });

  it('measures elevation from the horizontal plane of the ellipsoid', () => {
    const level = pointFrom(frame, 0, 500, 0);
    expect(lookAngles(frame, level.x, level.y, level.z).elevationDeg).toBeCloseTo(0, 9);
    const up45 = pointFrom(frame, 300, 0, 300);
    expect(lookAngles(frame, up45.x, up45.y, up45.z).elevationDeg).toBeCloseTo(45, 9);
    const below = pointFrom(frame, 0, 100, -100);
    expect(lookAngles(frame, below.x, below.y, below.z).elevationDeg).toBeCloseTo(-45, 9);
  });

  it('has no direction for a point at the observer', () => {
    const p = frame.positionEcefKm;
    const look = lookAngles(frame, p.x, p.y, p.z);
    expect(look.rangeKm).toBe(0);
    expect(look.elevationDeg).toBeNaN();
  });

  it('works at a pole and across the date line', () => {
    const pole = observerFrame({ latitudeDeg: 90, longitudeDeg: 0, heightKm: 0 });
    const overPole = geodeticToEcef(90, 0, 1000);
    expect(lookAngles(pole, overPole.x, overPole.y, overPole.z).elevationDeg).toBeCloseTo(90, 6);
    const fiji = observerFrame({ latitudeDeg: -17, longitudeDeg: 179.9, heightKm: 0 });
    const east = geodeticToEcef(-17, -179.9, 0);
    expect(lookAngles(fiji, east.x, east.y, east.z).azimuthDeg).toBeCloseTo(90, 0);
  });
});

describe('observerFrame', () => {
  it('refuses a place that is not on the Earth', () => {
    expect(() => observerFrame({ latitudeDeg: 91, longitudeDeg: 0, heightKm: 0 })).toThrow(
      RangeError,
    );
    expect(() => observerFrame({ latitudeDeg: 0, longitudeDeg: 181, heightKm: 0 })).toThrow(
      RangeError,
    );
    expect(isValidObserver({ latitudeDeg: Number.NaN, longitudeDeg: 0, heightKm: 0 })).toBe(false);
    expect(isValidObserver({ latitudeDeg: -90, longitudeDeg: -180, heightKm: 0 })).toBe(true);
  });

  it('has three unit vectors at right angles', () => {
    const { east, north, up } = observerFrame({ latitudeDeg: 37, longitudeDeg: -122, heightKm: 0 });
    const dot = (a: typeof east, b: typeof east) => a.x * b.x + a.y * b.y + a.z * b.z;
    for (const v of [east, north, up]) expect(dot(v, v)).toBeCloseTo(1, 12);
    expect(dot(east, north)).toBeCloseTo(0, 12);
    expect(dot(east, up)).toBeCloseTo(0, 12);
    expect(dot(north, up)).toBeCloseTo(0, 12);
  });
});

describe('horizonCrossing', () => {
  it('is a rise when the object goes from not above to above', () => {
    expect(horizonCrossing(9.9, 10.1)).toBe('rise');
    expect(horizonCrossing(10, 10.1)).toBe('rise');
    expect(horizonCrossing(-40, 60)).toBe('rise');
  });

  it('is a set when the object goes from above to not above', () => {
    expect(horizonCrossing(10.1, 9.9)).toBe('set');
    expect(horizonCrossing(10.1, 10)).toBe('set');
  });

  it('is nothing when the object stays on one side of the rule', () => {
    expect(horizonCrossing(9, 10)).toBeNull();
    expect(horizonCrossing(11, 80)).toBeNull();
    expect(horizonCrossing(10, 10)).toBeNull();
  });

  it('is nothing when the object could not be placed at either update', () => {
    expect(horizonCrossing(Number.NaN, 50)).toBeNull();
    expect(horizonCrossing(50, Number.NaN)).toBeNull();
  });
});

describe('compassPoint', () => {
  it('names the sixteen points, each centred on its direction', () => {
    expect(compassPoint(0)).toBe('N');
    expect(compassPoint(11.24)).toBe('N');
    expect(compassPoint(11.26)).toBe('NNE');
    expect(compassPoint(90)).toBe('E');
    expect(compassPoint(180)).toBe('S');
    expect(compassPoint(270)).toBe('W');
    expect(compassPoint(348.76)).toBe('N');
    expect(compassPoint(360)).toBe('N');
    expect(compassPoint(-90)).toBe('W');
  });

  it('refuses a direction that is not a number', () => {
    expect(() => compassPoint(Number.NaN)).toThrow(RangeError);
  });
});

describe('footprintAngleDeg', () => {
  it('is the angle at which an object at that height is seen at the minimum elevation', () => {
    const altitude = 550;
    const angle = footprintAngleDeg(altitude, WGS84_SEMI_MAJOR_AXIS_KM);
    // Check on a sphere: an observer on the x axis, the object `angle` away along the equator.
    const r = WGS84_SEMI_MAJOR_AXIS_KM;
    const a = (angle * Math.PI) / 180;
    const dx = (r + altitude) * Math.cos(a) - r;
    const dy = (r + altitude) * Math.sin(a);
    expect((Math.atan2(dx, dy) * 180) / Math.PI).toBeCloseTo(MIN_ELEVATION_DEG, 9);
  });
});
