import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  julianCenturiesTt,
  temeToJ2000,
  temeToJ2000Matrix,
  TT_MINUS_UTC_S,
  type Matrix3,
} from './frames.ts';
import { NUTATION_1980_ROWS } from './nutation-1980-table.ts';
import { inRepository } from './record.ts';
import { readNutationRows } from './reference/read-nutation-source.ts';
import { parseUtc } from './utc.ts';
import { length, subtract } from './vector.ts';
import { WORKED_EXAMPLE } from './worked-example.ts';

const reference = readFileSync(inRepository('verification/station/reference/erfa_nut80.c'), 'utf8');
const example = WORKED_EXAMPLE;
const exampleMs = parseUtc(example.utc);

describe('the nutation series', () => {
  it('has the 106 rows of the reference source, value for value', () => {
    const rows = readNutationRows(reference);
    expect(rows).toHaveLength(106);
    expect(NUTATION_1980_ROWS.map((row) => [...row])).toEqual(rows);
  });

  it('uses the argument polynomials printed in the reference source', () => {
    // The text of frames.ts must carry the same numbers as the reference routine.
    const frames = readFileSync(inRepository('verification/station/frames.ts'), 'utf8');
    const polynomials = [
      ['485866.733', '715922.633', '31.31', '0.064', '1325.0'],
      ['1287099.804', '1292581.224', '-0.577', '0.012', '99.0'],
      ['335778.877', '295263.137', '-13.257', '0.011', '1342.0'],
      ['1072261.307', '1105601.328', '-6.891', '0.019', '1236.0'],
      ['450160.28', '-482890.539', '7.455', '0.008', '-5.0'],
    ];
    for (const numbers of polynomials) {
      for (const number of numbers) {
        expect(reference, number).toContain(number);
        expect(frames, number).toContain(number);
      }
    }
  });
});

describe('the conversion from the orbit model frame to J2000', () => {
  it('counts Julian centuries of Terrestrial Time as the worked example does', () => {
    // The example states 0.0426236319 centuries.
    expect(julianCenturiesTt(exampleMs, example.ttMinusUtcS)).toBeCloseTo(0.0426236319, 10);
  });

  it('reproduces the published worked example to a millimetre and a tenth of a millimetre a second', () => {
    const position = temeToJ2000(example.temePositionKm, exampleMs, example.ttMinusUtcS);
    const velocity = temeToJ2000(example.temeVelocityKmS, exampleMs, example.ttMinusUtcS);
    expect(length(subtract(position, example.j2000PositionKm))).toBeLessThan(1e-6);
    expect(length(subtract(velocity, example.j2000VelocityKmS))).toBeLessThan(1e-7);
  });

  it('is what separates the two frames: left out, the example is kilometres off', () => {
    const untouched = length(subtract(example.temePositionKm, example.j2000PositionKm));
    expect(untouched).toBeGreaterThan(9);
  });

  it('differs by centimetres, not more, when only the first term of the equinox angle is used', () => {
    const geometric = temeToJ2000(
      example.temePositionKm,
      exampleMs,
      example.ttMinusUtcS,
      'geometric_only',
    );
    const offKm = length(subtract(geometric, example.j2000PositionKm));
    expect(offKm).toBeGreaterThan(1e-5);
    expect(offKm).toBeLessThan(2e-4);
  });

  it('is a pure rotation', () => {
    const m: Matrix3 = temeToJ2000Matrix(parseUtc('2026-12-02T12:00:00'));
    for (const i of [0, 1, 2] as const) {
      for (const j of [0, 1, 2] as const) {
        const dotOfRows = m[i][0] * m[j][0] + m[i][1] * m[j][1] + m[i][2] * m[j][2];
        expect(dotOfRows).toBeCloseTo(i === j ? 1 : 0, 14);
      }
    }
  });

  it('turns the frame by about 0.37 degrees in December 2026', () => {
    const m = temeToJ2000Matrix(parseUtc('2026-12-02T12:00:00'));
    const angleDeg = (Math.acos((m[0][0] + m[1][1] + m[2][2] - 1) / 2) * 180) / Math.PI;
    expect(angleDeg).toBeGreaterThan(0.35);
    expect(angleDeg).toBeLessThan(0.4);
  });

  it('moves a position at the station distance by less than a millimetre for a second of clock error in TT', () => {
    const timeMs = parseUtc('2026-12-02T12:00:00');
    const position = { x: 4000, y: 4000, z: 3800 };
    const stated = temeToJ2000(position, timeMs, TT_MINUS_UTC_S);
    const oneSecondOff = temeToJ2000(position, timeMs, TT_MINUS_UTC_S + 1);
    expect(length(subtract(stated, oneSecondOff))).toBeLessThan(1e-6);
  });
});
