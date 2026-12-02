import { describe, expect, it } from 'vitest';
import { splitDifference, summarise } from './compare.ts';
import { computeDay, NO_PERSON_INPUTS } from './day.ts';
import { elementSetGuard } from './fetch.ts';
import { fixtureElementSetText, fixtureTrajectoryText } from './fixture.ts';
import { judgeMeasure, type DayForVerdict } from './measure.ts';
import type { OemState } from './oem.ts';
import { createStationPropagator } from './propagator.ts';
import { orbitLibraryVersion, type DayRecord } from './record.ts';
import { selectSamples } from './selection.ts';
import { summaryMarkdown } from './summary.ts';

const HOUR_MS = 3_600_000;
const T0 = Date.UTC(2026, 11, 2, 0, 0, 0);

/** State vectors every four minutes from `fromH` to `toH` hours after T0. */
function statesBetween(fromH: number, toH: number): OemState[] {
  const states: OemState[] = [];
  for (let ms = T0 + fromH * HOUR_MS; ms <= T0 + toH * HOUR_MS; ms += 240_000) {
    states.push({
      timeText: new Date(ms).toISOString(),
      timeMs: ms,
      positionKm: { x: 6800, y: 0, z: 0 },
      velocityKmS: { x: 0, y: 7.66, z: 0 },
    });
  }
  return states;
}

describe('choosing the samples', () => {
  const states = statesBetween(0, 48);
  const base = {
    states,
    epochMs: T0 + 20 * HOUR_MS,
    creationMs: T0 + 10 * HOUR_MS,
    usableStartMs: T0,
    usableStopMs: T0 + 48 * HOUR_MS,
    manoeuvreTimesMs: [],
  };

  it('keeps exactly the state vectors within 12 hours of the epoch and of the creation time', () => {
    const { samples, counts } = selectSamples(base);
    // Epoch window 8 h to 32 h, creation window -2 h to 22 h: together 8 h to 22 h, ends included.
    expect(samples[0]?.timeMs).toBe(T0 + 8 * HOUR_MS);
    expect(samples[samples.length - 1]?.timeMs).toBe(T0 + 22 * HOUR_MS);
    expect(samples).toHaveLength(14 * 15 + 1);
    expect(counts).toEqual({
      statesInFile: 48 * 15 + 1,
      insideUsableSpan: 48 * 15 + 1,
      withinWindowOfEpoch: 24 * 15 + 1,
      alsoWithinWindowOfCreation: 14 * 15 + 1,
      removedAsAfterAManoeuvre: 0,
      selected: 14 * 15 + 1,
    });
  });

  it('takes the file own times and nothing between them', () => {
    const { samples } = selectSamples(base);
    for (const sample of samples) expect(states).toContain(sample);
  });

  it('keeps nothing later than the earliest listed manoeuvre', () => {
    const { samples, counts, earliestManoeuvreMs } = selectSamples({
      ...base,
      manoeuvreTimesMs: [T0 + 30 * HOUR_MS, T0 + 12 * HOUR_MS + 1],
    });
    expect(earliestManoeuvreMs).toBe(T0 + 12 * HOUR_MS + 1);
    expect(samples[samples.length - 1]?.timeMs).toBe(T0 + 12 * HOUR_MS);
    expect(counts.removedAsAfterAManoeuvre).toBe(10 * 15);
    expect(counts.selected + counts.removedAsAfterAManoeuvre).toBe(
      counts.alsoWithinWindowOfCreation,
    );
  });

  it('finds no sample when the file was created long before the element set', () => {
    const { samples } = selectSamples({ ...base, epochMs: T0 + 47 * HOUR_MS });
    expect(samples).toEqual([]);
  });

  it('leaves out state vectors outside the span the file declares usable', () => {
    const { counts } = selectSamples({ ...base, usableStartMs: T0 + 9 * HOUR_MS });
    expect(counts.selected).toBe(13 * 15 + 1);
  });
});

describe('measuring a difference', () => {
  it('splits a difference along the published orbit own axes', () => {
    const split = splitDifference(
      { x: 1, y: 2, z: 3 },
      { x: 6800, y: 0, z: 0 },
      { x: 0, y: 7.66, z: 0 },
    );
    expect(split.radialKm).toBeCloseTo(1, 12);
    expect(split.alongTrackKm).toBeCloseTo(2, 12);
    expect(split.crossTrackKm).toBeCloseTo(3, 12);
  });

  it('gives the smallest, the median and the largest', () => {
    expect(summarise([3, 1, 2])).toEqual({ count: 3, smallest: 1, median: 2, largest: 3 });
    expect(summarise([4, 1, 2, 3])?.median).toBe(2.5);
    expect(summarise([])).toBeUndefined();
  });
});

describe('the comparison on the saved pair of files', () => {
  const propagator = createStationPropagator(orbitLibraryVersion());
  const run = (fault: 'none' | 'skip_frame_conversion' | 'clock_plus_2_s') =>
    computeDay(
      fixtureTrajectoryText(),
      fixtureElementSetText(),
      propagator,
      NO_PERSON_INPUTS,
      fault,
    );

  it('agrees within the tolerance at every one of its 83 samples', () => {
    const day = run('none');
    expect(day.samples).toHaveLength(83);
    expect(day.samples_beyond_tolerance).toBe(0);
    expect(day.held_because).toEqual([]);
    expect(day.trajectory_header.manoeuvres_listed).toBe(0);
    expect(day.summary.difference_km?.largest).toBeLessThan(10);
  });

  it('puts every sample beyond the tolerance when the frame conversion is left out', () => {
    const day = run('skip_frame_conversion');
    expect(day.samples_beyond_tolerance).toBe(83);
    expect(day.summary.difference_km?.largest).toBeGreaterThan(40);
  });

  it('puts every sample beyond the tolerance, along the track, when the clock is two seconds late', () => {
    const day = run('clock_plus_2_s');
    expect(day.samples_beyond_tolerance).toBe(83);
    // Two seconds at the station speed of about 7.66 km/s, ahead of the published position.
    expect(day.summary.along_track_km?.median).toBeGreaterThan(14);
    expect(day.summary.along_track_km?.median).toBeLessThan(17);
  });

  it('holds a day whose header carries a line nobody has read, until a person accepts it', () => {
    const text = fixtureTrajectoryText().replace(
      'COMMENT Units are in kg and m^2',
      'COMMENT Units are in kg and m^2\r\nCOMMENT A reboost is planned',
    );
    const held = computeDay(text, fixtureElementSetText(), propagator);
    expect(held.trajectory_header.unrecognised_comments).toEqual(['A reboost is planned']);
    expect(held.held_because).toHaveLength(1);
    const accepted = computeDay(text, fixtureElementSetText(), propagator, {
      manoeuvres: [{ timeUtc: '2026-11-30T14:00:00', fromUnrecognisedLine: 1 }],
      acceptComments: true,
    });
    expect(accepted.held_because).toEqual([]);
    expect(accepted.selection.removedAsAfterAManoeuvre).toBe(52);
    expect(accepted.samples[accepted.samples.length - 1]?.time_utc).toBe('2026-11-30T14:00:00.000');
    expect(accepted.person_inputs.manoeuvres).toEqual([
      { time_utc: '2026-11-30T14:00:00', read_from_comment: 'A reboost is planned' },
    ]);
  });

  it('takes a manoeuvre time from a person only with the unrecognised line it was read from', () => {
    // The saved file has no unrecognised line: nothing a person says may remove a sample from it.
    const manoeuvre = { timeUtc: '2026-11-30T14:00:00', fromUnrecognisedLine: 1 };
    expect(() =>
      computeDay(fixtureTrajectoryText(), fixtureElementSetText(), propagator, {
        manoeuvres: [manoeuvre],
        acceptComments: true,
      }),
    ).toThrow(/this file has 0 such line/);
    const text = fixtureTrajectoryText().replace(
      'COMMENT Units are in kg and m^2',
      'COMMENT Units are in kg and m^2\r\nCOMMENT A reboost is planned',
    );
    expect(() =>
      computeDay(text, fixtureElementSetText(), propagator, {
        manoeuvres: [{ ...manoeuvre, fromUnrecognisedLine: 2 }],
        acceptComments: true,
      }),
    ).toThrow(/line 2 was named/);
  });
});

describe('the verdict', () => {
  /** A day whose samples run from 00:00 to 20:00 UTC of its own date. */
  const day = (
    date: string,
    differencesKm: number[],
    extra: Partial<DayForVerdict> = {},
  ): DayForVerdict => ({
    date,
    trajectorySha256: `file of ${date}`,
    differencesKm,
    sampleSpanMs:
      differencesKm.length === 0
        ? null
        : [Date.parse(`${date}T00:00:00Z`), Date.parse(`${date}T20:00:00Z`)],
    heldBecause: [],
    ...extra,
  });
  const thirty = (km: number): number[] => Array.from({ length: 30 }, () => km);

  it('is not complete before three days exist, and says how many there are', () => {
    expect(judgeMeasure([]).statement).toBe('0 of 3 days collected; not yet complete');
    const one = judgeMeasure([day('2026-12-02', thirty(2))]);
    expect(one.result).toBe('incomplete');
    expect(one.statement).toBe('1 of 3 days collected; not yet complete');
  });

  it('passes with three days of thirty samples all within 10 km, 10 km itself included', () => {
    const verdict = judgeMeasure([
      day('2026-12-02', thirty(2)),
      day('2026-12-03', thirty(10)),
      day('2026-12-05', thirty(0.5)),
    ]);
    expect(verdict.result).toBe('pass');
    expect(verdict.samplesCounted).toBe(90);
  });

  it('is a miss when one sample of ninety is beyond 10 km', () => {
    const verdict = judgeMeasure([
      day('2026-12-02', thirty(2)),
      day('2026-12-03', [...thirty(2).slice(1), 10.001]),
      day('2026-12-05', thirty(2)),
    ]);
    expect(verdict.result).toBe('miss');
    expect(verdict.days[1]?.result).toBe('miss');
    expect(verdict.statement).toContain('MISS');
  });

  it('does not count a day with 29 samples, a held day, or a day that reuses a trajectory file', () => {
    const verdict = judgeMeasure([
      day('2026-12-02', thirty(2)),
      day('2026-12-03', thirty(2).slice(1)),
      day('2026-12-04', thirty(2), { heldBecause: ['a comment line was not recognised'] }),
      day('2026-12-05', thirty(2), { trajectorySha256: 'file of 2026-12-02' }),
      day('2026-12-06', thirty(2)),
    ]);
    expect(verdict.days.map((d) => d.counted)).toEqual([true, false, false, false, true]);
    expect(verdict.result).toBe('incomplete');
    expect(verdict.statement).toBe('2 of 3 days collected; not yet complete');
  });

  it('does not count a day whose samples cover hours an earlier counted day covered', () => {
    // A file issued again within a day: another checksum, nearly the same hours.
    const morning: [number, number] = [
      Date.parse('2026-12-02T10:00:00Z'),
      Date.parse('2026-12-03T06:00:00Z'),
    ];
    const reissued: [number, number] = [
      Date.parse('2026-12-02T14:00:00Z'),
      Date.parse('2026-12-03T10:00:00Z'),
    ];
    const after: [number, number] = [
      Date.parse('2026-12-03T06:00:01Z'),
      Date.parse('2026-12-04T02:00:00Z'),
    ];
    const verdict = judgeMeasure([
      day('2026-12-02', thirty(2), { sampleSpanMs: morning }),
      day('2026-12-03', thirty(2), { sampleSpanMs: reissued }),
      day('2026-12-04', thirty(2), { sampleSpanMs: after }),
    ]);
    expect(verdict.days.map((d) => d.counted)).toEqual([true, false, true]);
    expect(verdict.days[1]?.notCountedBecause).toEqual([
      'its samples cover hours already covered by the samples of 2026-12-02',
    ]);
    // The day that was not counted does not block the next one.
    expect(verdict.statement).toBe('2 of 3 days collected; not yet complete');
    // One shared instant is enough.
    const touching = judgeMeasure([
      day('2026-12-02', thirty(2), { sampleSpanMs: morning }),
      day('2026-12-03', thirty(2), { sampleSpanMs: [morning[1], after[1]] }),
    ]);
    expect(touching.days.map((d) => d.counted)).toEqual([true, false]);
  });

  it('does not hide a miss while the days are still being collected', () => {
    const verdict = judgeMeasure([day('2026-12-02', [...thirty(2), 45])]);
    expect(verdict.result).toBe('incomplete');
    expect(verdict.anySampleBeyondTolerance).toBe(true);
    expect(verdict.statement).toContain('will be a miss');
  });
});

describe('the guard on the element-set publisher', () => {
  const now = Date.UTC(2026, 11, 2, 16, 0, 0);

  it('allows the first request', () => {
    expect(elementSetGuard(now, []).allowed).toBe(true);
  });

  it('refuses a request less than two hours after the last one, and allows it at two hours', () => {
    expect(elementSetGuard(now, [now - 5 * HOUR_MS, now - 2 * HOUR_MS + 1]).allowed).toBe(false);
    expect(elementSetGuard(now, [now - 2 * HOUR_MS]).allowed).toBe(true);
    expect(elementSetGuard(now, [now - 1]).allowedFromMs).toBe(now - 1 + 2 * HOUR_MS);
  });
});

describe('the summary', () => {
  const propagator = createStationPropagator(orbitLibraryVersion());
  const record: DayRecord = {
    schema: 1,
    what: 'test',
    command: 'test',
    date: '2026-11-30',
    computed_utc: '2026-11-30T18:00:00.000Z',
    system: { platform: 'test', node: 'test' },
    propagator: {
      name: propagator.name,
      uses_site_code: propagator.usesSiteCode,
      library: 'satellite.js',
      library_version: propagator.libraryVersion,
    },
    frame_conversion: 'test',
    inputs: { trajectory: null, element_set: null },
    no_result: null,
    computation: computeDay(fixtureTrajectoryText(), fixtureElementSetText(), propagator),
  };

  it('says plainly that the measure is not complete after one day', () => {
    const text = summaryMarkdown([record], 'test');
    expect(text).toContain('**1 of 3 days collected; not yet complete.**');
    expect(text).toContain('| 2026-11-30 | yes | 83 |');
    expect(text).toContain('lists no event and no manoeuvre');
  });

  it('says so when no day exists', () => {
    expect(summaryMarkdown([], 'test')).toContain('**0 of 3 days collected; not yet complete.**');
  });

  it('names a day that gave no result and does not count it', () => {
    const failed: DayRecord = {
      ...record,
      date: '2026-12-01',
      no_result: 'status 403, not 200',
      computation: null,
    };
    const text = summaryMarkdown([record, failed], 'test');
    expect(text).toContain('Not counted: no result: status 403, not 200');
    expect(text).toContain('**1 of 3 days collected; not yet complete.**');
  });
});
