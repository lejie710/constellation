/**
 * The orbit model against its published verification cases, through the code
 * the site uses. The method and the reference are described in `cases.ts`;
 * the result is written to `evidence/orbit-model/` by `write-evidence.ts`.
 *
 * This file fails when:
 * - a reference file is not the one that was downloaded;
 * - any case other than the one known miss falls outside the approved
 *   tolerance, or the known miss stops being one;
 * - a case the reference ends in an error does not end in an error here;
 * - the committed evidence no longer says what the code gives now.
 *
 * The approved tolerance is not changed here. Case 31 is a miss against it,
 * is counted as a miss in the evidence, and is pinned below so that it cannot
 * change unnoticed; `docs/orbit.md`, section 5, gives its cause.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  parseExpectedOutput,
  parseVerificationElementSets,
  POSITION_TOLERANCE_M,
  readReferenceFile,
  REPOSITORY_ROOT,
  runVerification,
  scheduledTimes,
  totalsOf,
  VELOCITY_TOLERANCE_MM_S,
  type CaseResult,
  type Totals,
} from './cases.ts';

/** The cases that miss the approved tolerance through the site's code, by position in the file. */
const KNOWN_MISSES = [31];

const run = runVerification();

interface Evidence {
  readonly measure: {
    readonly position_tolerance_m: number;
    readonly velocity_tolerance_mm_s: number;
  };
  readonly site_code_path: { readonly totals: Totals; readonly cases: readonly CaseResult[] };
}

describe('the reference files', () => {
  it('are the files that were downloaded', () => {
    // readReferenceFile throws on any other content.
    expect(run.referenceFiles.map((f) => f.path)).toEqual(['SGP4-VER.TLE', 'tforverf.out']);
  });

  it('hold one expected case for each element set, with times that follow its schedule', () => {
    const cases = parseVerificationElementSets(readReferenceFile('SGP4-VER.TLE').text);
    const expected = parseExpectedOutput(readReferenceFile('tforverf.out').text);
    expect(expected.length).toBe(cases.length);
    cases.forEach((testCase, i) => {
      expect(expected[i]?.catalogueNumber).toBe(testCase.catalogueNumber);
      expect(expected[i]?.states.length).toBeLessThanOrEqual(scheduledTimes(testCase).length);
      expect(expected[i]?.states.length).toBeGreaterThan(0);
    });
  });
});

describe('the published cases through the code the site uses', () => {
  it('uses the tolerance that was approved: 1 metre and 1 millimetre a second', () => {
    expect(POSITION_TOLERANCE_M).toBe(1);
    expect(VELOCITY_TOLERANCE_MM_S).toBe(1);
  });

  for (const result of run.site) {
    const name = `case ${String(result.index)}, object ${String(result.catalogueNumber)}`;
    if (KNOWN_MISSES.includes(result.index)) {
      it(`${name}: is the known miss, unchanged`, () => {
        // The reference lists one line; the model reports error 3 at the epoch, so no state is compared.
        expect(result.pass).toBe(false);
        expect(result.timesListed).toBe(1);
        expect(result.timesCompared).toBe(0);
        expect(result.errorNumberWhereStateListed).toBe(3);
        expect(result.endsInErrorAsReference).toBe(true);
      });
      continue;
    }
    it(`${name}: every listed time is within the tolerance`, () => {
      expect(result.errorsWhereStateListed).toBe(0);
      expect(result.timesCompared).toBe(result.timesListed);
      expect(result.maxPositionDifferenceM).toBeLessThanOrEqual(POSITION_TOLERANCE_M);
      expect(result.maxVelocityDifferenceMmS).toBeLessThanOrEqual(VELOCITY_TOLERANCE_MM_S);
      expect(result.pass).toBe(true);
    });
    if (result.referenceEndsInError) {
      it(`${name}: ends in an error where the reference does`, () => {
        expect(result.endsInErrorAsReference).toBe(true);
      });
    }
  }

  it('misses exactly the known cases', () => {
    expect(totalsOf(run.site).missedCases).toEqual(KNOWN_MISSES);
  });

  it('is told apart from a wrong operation mode by the same cases', () => {
    // The library's own paths run in mode i and miss case 16 by hundreds of metres:
    // the harness can tell a real difference from rounding.
    const missed = totalsOf(run.libraryFieldsModeI).missedCases;
    expect(missed).toContain(16);
    const case16 = run.libraryFieldsModeI[15];
    expect(case16?.maxPositionDifferenceM).toBeGreaterThan(100);
  });
});

describe('the committed evidence', () => {
  const evidence = JSON.parse(
    readFileSync(resolve(REPOSITORY_ROOT, 'evidence/orbit-model/cases.json'), 'utf8'),
  ) as Evidence;

  it('states the approved tolerance', () => {
    expect(evidence.measure.position_tolerance_m).toBe(POSITION_TOLERANCE_M);
    expect(evidence.measure.velocity_tolerance_mm_s).toBe(VELOCITY_TOLERANCE_MM_S);
  });

  it('has the totals and the verdicts the code gives now', () => {
    expect(evidence.site_code_path.totals).toEqual(totalsOf(run.site));
    const verdicts = (results: readonly CaseResult[]) =>
      results.map((r) => ({
        index: r.index,
        object: r.catalogueNumber,
        timesListed: r.timesListed,
        timesCompared: r.timesCompared,
        endsInErrorAsReference: r.endsInErrorAsReference,
        pass: r.pass,
      }));
    expect(verdicts(evidence.site_code_path.cases)).toEqual(verdicts(run.site));
  });

  it('has the largest differences the code gives now, to within one percent', () => {
    // One percent, not equality: another machine's arithmetic may differ in the last bit.
    const close = (recorded: number | null, now: number | null): boolean =>
      recorded === null || now === null
        ? recorded === now
        : Math.abs(recorded - now) <= 0.01 * Math.max(Math.abs(recorded), Math.abs(now));
    const stale = run.site
      .map((now, i) => ({ now, recorded: evidence.site_code_path.cases[i] }))
      .filter(
        ({ now, recorded }) =>
          recorded === undefined ||
          !close(recorded.maxPositionDifferenceM, now.maxPositionDifferenceM) ||
          !close(recorded.maxVelocityDifferenceMmS, now.maxVelocityDifferenceMmS),
      )
      .map(({ now }) => now.index);
    expect(stale).toEqual([]);
  });
});
