/**
 * The rules of a run that are about requests: which address is asked, how
 * often, and when nobody is asked at all. The run is given a fake clock and
 * fake requests, and the requests are counted. No network.
 */
import { describe, expect, it } from 'vitest';
import type { DayComputation } from './day.ts';
import {
  earlierElementSetRequestsMs,
  ELEMENT_SET_MIN_INTERVAL_HOURS,
  ELEMENT_SET_URL,
  TRAJECTORY_URL,
} from './fetch.ts';
import { fixtureElementSetText, fixtureTrajectoryText } from './fixture.ts';
import type { FetchRecord } from './record.ts';
import { takeDay, trajectoryProblem, type DayTaking } from './take-day.ts';

const NOW = Date.UTC(2026, 11, 5, 9, 30, 0);
const HOUR_MS = 3_600_000;

interface Answer {
  readonly status: number;
  readonly text: string;
}

/** A run whose requests are answered from a table, and counted. */
function fakeRun(
  answers: Partial<Record<string, Answer>>,
  changes: Partial<DayTaking> = {},
): { taking: DayTaking; requested: string[]; recorded: FetchRecord[]; computed: number[] } {
  const requested: string[] = [];
  const recorded: FetchRecord[] = [];
  const computed: number[] = [];
  const saved = new Map<string, string>();
  const taking: DayTaking = {
    nowMs: NOW,
    earlierElementSetRequestsMs: [],
    runExists: () => false,
    request: (what, url, runDate, savedAs) => {
      requested.push(url);
      const answer = answers[url] ?? { status: 404, text: '' };
      saved.set(savedAs, answer.text);
      const ok = answer.status === 200;
      return Promise.resolve({
        what,
        url,
        run_date: runDate,
        started_utc: new Date(NOW).toISOString(),
        finished_utc: new Date(NOW).toISOString(),
        status: answer.status,
        etag: null,
        last_modified: null,
        content_length: null,
        bytes: answer.text.length,
        sha256: null,
        saved_as: savedAs,
        headers_saved_as: null,
        ok,
        problem: ok ? null : `status ${answer.status}, not 200`,
      });
    },
    recordRequest: (request) => recorded.push(request),
    readSaved: (savedAs) => saved.get(savedAs) ?? '',
    compute: (trajectoryText, elementSetText) => {
      computed.push(trajectoryText.length + elementSetText.length);
      return { samples: [] } as unknown as DayComputation;
    },
    ...changes,
  };
  return { taking, requested, recorded, computed };
}

const GOOD: Record<string, Answer> = {
  [TRAJECTORY_URL]: { status: 200, text: fixtureTrajectoryText() },
  [ELEMENT_SET_URL]: { status: 200, text: fixtureElementSetText() },
};

describe('the two addresses', () => {
  it('asks for the standard element set of the station, as one object, as CSV', () => {
    const url = new URL(ELEMENT_SET_URL);
    expect(url.protocol).toBe('https:');
    expect(url.hostname).toBe('celestrak.org');
    expect(url.pathname).toBe('/NORAD/elements/gp.php');
    expect([...url.searchParams.entries()]).toEqual([
      ['CATNR', '25544'],
      ['FORMAT', 'csv'],
    ]);
  });

  it('never asks for the supplemental element sets, which are made from the trajectory itself', () => {
    expect(ELEMENT_SET_URL.toLowerCase()).not.toContain('sup');
  });

  it('asks for the trajectory file at its published address', () => {
    const url = new URL(TRAJECTORY_URL);
    expect(url.hostname).toBe('nasa-public-data.s3.amazonaws.com');
    expect(url.pathname).toBe('/iss-coords/current/ISS_OEM/ISS.OEM_J2K_EPH.txt');
  });
});

describe('a run', () => {
  it('asks each publisher once, the trajectory first, and computes the day', async () => {
    const { taking, requested, recorded, computed } = fakeRun(GOOD);
    const outcome = await takeDay(taking);
    expect(requested).toEqual([TRAJECTORY_URL, ELEMENT_SET_URL]);
    expect(recorded.map((request) => request.url)).toEqual(requested);
    expect(computed).toHaveLength(1);
    expect(outcome.kind).toBe('finished');
    if (outcome.kind !== 'finished') return;
    expect(outcome.date).toBe('2026-12-05');
    expect(outcome.noResult).toBeNull();
    expect(outcome.inputs.trajectory?.saved_as).toBe(
      'verification/station/runs/2026-12-05/ISS.OEM_J2K_EPH.txt',
    );
  });

  it('asks nobody when the element-set publisher was asked less than two hours ago', async () => {
    const { taking, requested } = fakeRun(GOOD, {
      earlierElementSetRequestsMs: [NOW - ELEMENT_SET_MIN_INTERVAL_HOURS * HOUR_MS + 1],
    });
    const outcome = await takeDay(taking);
    expect(requested).toEqual([]);
    expect(outcome.kind).toBe('refused');
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(
      /asked less than 2 hours ago\. Not before 2026-12-05T09:30:00\.001Z/,
    );
  });

  it('asks nobody when a run for this UTC date already exists', async () => {
    const { taking, requested } = fakeRun(GOOD, { runExists: (date) => date === '2026-12-05' });
    const outcome = await takeDay(taking);
    expect(requested).toEqual([]);
    expect(outcome.kind === 'refused' && outcome.reason).toMatch(
      /a run for 2026-12-05 \(UTC\) already exists/,
    );
  });

  it('does not ask the element-set publisher when the trajectory request fails', async () => {
    const { taking, requested, computed } = fakeRun({
      ...GOOD,
      [TRAJECTORY_URL]: { status: 503, text: '' },
    });
    const outcome = await takeDay(taking);
    expect(requested).toEqual([TRAJECTORY_URL]);
    expect(computed).toEqual([]);
    expect(outcome.kind === 'finished' && outcome.noResult).toMatch(
      /the trajectory request failed \(status 503, not 200\); the element-set publisher was not asked/,
    );
  });

  const changedFiles: readonly [string, string, RegExp][] = [
    ['is in another frame', fixtureTrajectoryText().replace('= EME2000', '= ICRF'), /REF_FRAME/],
    [
      'carries a key the comparison does not know',
      fixtureTrajectoryText().replace(
        'META_STOP',
        'REF_FRAME_EPOCH = 2000-01-01T12:00:00\nMETA_STOP',
      ),
      /REF_FRAME_EPOCH is a key this comparison does not know/,
    ],
    [
      'has a creation date that cannot be read',
      fixtureTrajectoryText().replace('2026-11-30T17:26:38.580', '2026-334T17:26:38.580'),
      /CREATION_DATE cannot be read/,
    ],
    ['cannot be read at all', 'not a trajectory file\n', /expected KEY = value/],
  ];
  for (const [name, text, reason] of changedFiles) {
    it(`does not ask the element-set publisher when the trajectory file ${name}`, async () => {
      const { taking, requested, computed } = fakeRun({
        ...GOOD,
        [TRAJECTORY_URL]: { status: 200, text },
      });
      const outcome = await takeDay(taking);
      expect(requested).toEqual([TRAJECTORY_URL]);
      expect(computed).toEqual([]);
      expect(outcome.kind === 'finished' && outcome.noResult).toMatch(reason);
      expect(outcome.kind === 'finished' && outcome.noResult).toMatch(
        /the element-set publisher was not asked/,
      );
    });
  }

  it('does not ask again when the element-set publisher refuses', async () => {
    const { taking, requested, recorded, computed } = fakeRun({
      ...GOOD,
      [ELEMENT_SET_URL]: { status: 403, text: 'refused' },
    });
    const outcome = await takeDay(taking);
    expect(requested).toEqual([TRAJECTORY_URL, ELEMENT_SET_URL]);
    expect(recorded).toHaveLength(2);
    expect(computed).toEqual([]);
    expect(outcome.kind === 'finished' && outcome.noResult).toBe(
      'the element-set request failed (status 403, not 200); not retried',
    );
  });

  it('records why when the two files cannot be compared', async () => {
    const { taking, requested } = fakeRun(GOOD, {
      compute: () => {
        throw new Error('the element-set file holds another object');
      },
    });
    const outcome = await takeDay(taking);
    expect(requested).toHaveLength(2);
    expect(outcome.kind === 'finished' && outcome.noResult).toBe(
      'the element-set file holds another object',
    );
  });

  it('finds nothing wrong with the saved copy of the trajectory file', () => {
    expect(trajectoryProblem(fixtureTrajectoryText())).toBeNull();
  });
});

describe('the times the guard is given', () => {
  const request = (url: string, runDate: string, startedUtc: string): FetchRecord =>
    ({ url, run_date: runDate, started_utc: startedUtc }) as FetchRecord;
  const recorded = [
    request(TRAJECTORY_URL, '2026-12-02', '2026-12-02T15:55:51.000Z'),
    request(ELEMENT_SET_URL, '2026-12-02', '2026-12-02T15:55:58.000Z'),
  ];

  it('takes every recorded request to the element-set publisher and no other', () => {
    expect(earlierElementSetRequestsMs(recorded, [])).toEqual([
      Date.parse('2026-12-02T15:55:58.000Z'),
    ]);
  });

  it('does not take the time on disk of a saved file whose request is recorded', () => {
    // In a fresh copy of the repository that time is the time of the copy.
    const copied = [{ runDate: '2026-12-02', modifiedMs: NOW - 60_000 }];
    expect(earlierElementSetRequestsMs(recorded, copied)).toEqual([
      Date.parse('2026-12-02T15:55:58.000Z'),
    ]);
  });

  it('takes the time on disk of a saved file whose request is not recorded', () => {
    const unrecorded = [{ runDate: '2026-12-04', modifiedMs: NOW - 60_000 }];
    expect(earlierElementSetRequestsMs(recorded, unrecorded)).toContain(NOW - 60_000);
    expect(earlierElementSetRequestsMs([], [{ runDate: '2026-12-02', modifiedMs: 5 }])).toEqual([
      5,
    ]);
  });
});
