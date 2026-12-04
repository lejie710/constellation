import { describe, expect, it } from 'vitest';
import {
  listWords,
  orbitLine,
  orbitSummary,
  pipelineLine,
  pipelineSummary,
  proofLines,
  proofSummary,
  stationLine,
  stationSummary,
  type OrbitProof,
  type PipelineProof,
  type StationDay,
  type StationProof,
} from './proof-words.ts';
import type { PublishedAt } from './published.ts';

const NOWHERE: PublishedAt = { siteUrl: null, repositoryFilesUrl: null };
const SOMEWHERE: PublishedAt = {
  siteUrl: 'https://site.example/',
  repositoryFilesUrl: 'https://files.example/main/',
};

const orbit = (over: Partial<OrbitProof> = {}): OrbitProof => ({
  cases: 33,
  passed: 32,
  missedCases: [31],
  positionToleranceM: 1,
  velocityToleranceMmS: 1,
  referenceRepeatsPreviousCase: [31],
  evidence: 'evidence/orbit-model/cases.md',
  diagnosis: 'evidence/orbit-model/case-31-diagnosis.json',
  ...over,
});

const day = (date: string, largestKm: number, beyondTolerance = 0): StationDay => ({
  date,
  counted: true,
  samples: 300,
  largestKm,
  beyondTolerance,
});

/** A station comparison with the given counted days, judged as the measure judges it. */
const station = (days: readonly StationDay[], over: Partial<StationProof> = {}): StationProof => {
  const beyond = days.reduce((sum, each) => sum + each.beyondTolerance, 0);
  return {
    daysRequired: 3,
    daysCounted: days.length,
    samplesCounted: days.reduce((sum, each) => sum + each.samples, 0),
    toleranceKm: 10,
    result: days.length < 3 ? 'incomplete' : beyond > 0 ? 'miss' : 'pass',
    beyondToleranceCounted: beyond,
    largestKm: days.length === 0 ? null : Math.max(...days.map((each) => each.largestKm ?? 0)),
    days,
    amendedOn: '2026-12-03',
    amendment: {
      firstRunOn: '2026-12-01',
      seenBefore: { samples: 83, smallestKm: 0.04, largestKm: 1.09 },
      fileAgeHours: null,
    },
    evidence: 'evidence/station/summary.md',
    ...over,
  };
};

const pipeline = (over: Partial<PipelineProof> = {}): PipelineProof => ({
  filesCompared: 10,
  filesDifferent: 0,
  elementSetsRead: 29437,
  elementSetsKept: 29401,
  elementSetsUnaccounted: 0,
  catalogueRowsRead: 71478,
  catalogueRowsKept: 71478,
  catalogueRowsUnaccounted: 0,
  evidence: 'evidence/pipeline/repeatability.md',
  accountingEvidence: 'evidence/pipeline/accounting.md',
  ...over,
});

describe('the orbit model’s line', () => {
  it('states the cases that passed out of all, and names the one miss in a few words', () => {
    const line = orbitLine(orbit(), NOWHERE);
    expect(line.text).toBe(
      'The orbit model was run on its published verification cases, through the same code the site uses. ' +
        '32 of 33 came out within 1 metre and 1 millimetre a second of the published values. ' +
        'One is a miss: case 31, where the reference file’s one line repeats the last line of the case before it.',
    );
    expect(line.miss).toBe(true);
    expect(line.links.map((link) => link.path)).toEqual([
      'evidence/orbit-model/cases.md',
      'evidence/orbit-model/case-31-diagnosis.json',
    ]);
  });

  it('never words a miss as anything but a miss, also when its cause was not examined', () => {
    const line = orbitLine(orbit({ referenceRepeatsPreviousCase: [], diagnosis: null }), NOWHERE);
    expect(line.text).toContain('32 of 33 came out within');
    expect(line.text.endsWith('One is a miss: case 31.')).toBe(true);
    expect(line.text).not.toContain('reference file');
    expect(line.links).toHaveLength(1);
  });

  it('counts several misses and names each', () => {
    const line = orbitLine(
      orbit({ passed: 30, missedCases: [4, 17, 31], referenceRepeatsPreviousCase: [31] }),
      NOWHERE,
    );
    expect(line.text).toContain('30 of 33 came out within');
    expect(line.text.endsWith('Three are misses: cases 4, 17 and 31.')).toBe(true);
  });

  it('says all when no case missed, and is then not a miss', () => {
    const line = orbitLine(orbit({ passed: 33, missedCases: [] }), NOWHERE);
    expect(line.text).toContain('All 33 came out within 1 metre and 1 millimetre a second');
    expect(line.text).not.toContain('miss');
    expect(line.miss).toBe(false);
    expect(line.links).toHaveLength(1);
  });
});

describe('the space station’s line', () => {
  const AMENDED =
    ' One condition of the rule was amended on 3 December 2026: it was removed after the first run gave no sample under it.' +
    ' A comparison outside the measure had been seen by then: 83 samples, 0.04 to 1.09 km.';
  const OPENING =
    'The space station’s computed position is compared against NASA’s published ISS trajectory, a prediction and not a measurement, on three different days. ';

  it('with no day yet says so, says not complete, and gives no figure', () => {
    const line = stationLine(station([]), NOWHERE);
    expect(line.text).toBe(`${OPENING}0 of 3 days so far: not complete.${AMENDED}`);
    expect(line.miss).toBe(false);
  });

  it('with one day gives that day’s figures and still says not complete', () => {
    const line = stationLine(station([{ ...day('2026-12-02', 3.709103), samples: 360 }]), NOWHERE);
    expect(line.text).toBe(
      `${OPENING}1 of 3 days so far: not complete. On 2 December 2026: 360 samples, the largest difference 3.7 km; ` +
        `the limit, written down before measuring, is 10 km.${AMENDED}`,
    );
  });

  it('with two days names both and still says not complete', () => {
    const line = stationLine(station([day('2026-12-02', 3.7), day('2026-12-04', 2.25)]), NOWHERE);
    expect(line.text).toContain('2 of 3 days so far: not complete.');
    expect(line.text).toContain(
      'On 2 December 2026 and 4 December 2026: 600 samples, the largest difference 3.7 km',
    );
    expect(line.miss).toBe(false);
  });

  it('with three days inside the limit is complete and says every sample is within it', () => {
    const line = stationLine(
      station([day('2026-12-02', 3.7), day('2026-12-04', 2.2), day('2026-12-05', 4.04)]),
      NOWHERE,
    );
    expect(line.text).toContain('All 3 days are in: 900 samples, the largest difference 4.0 km');
    expect(line.text).toContain('Every sample is within it.');
    expect(line.text).not.toContain('not complete');
    expect(line.text).not.toContain('miss');
    expect(line.miss).toBe(false);
  });

  it('with three days and a sample beyond the limit is a miss, in that word', () => {
    const line = stationLine(
      station([day('2026-12-02', 3.7), day('2026-12-04', 12.3, 2), day('2026-12-05', 4)]),
      NOWHERE,
    );
    expect(line.text).toContain('the largest difference 12.3 km');
    expect(line.text).toContain('A miss: 2 samples are further than the limit.');
    expect(line.text).not.toContain('Every sample is within it');
    expect(line.miss).toBe(true);
  });

  it('says already, before it is complete, that a sample beyond the limit will make it a miss', () => {
    const line = stationLine(station([day('2026-12-02', 14.5, 1)]), NOWHERE);
    expect(line.text).toContain('1 of 3 days so far: not complete.');
    expect(line.text).toContain(
      '1 sample is further than the limit already, so this will be a miss.',
    );
    expect(line.miss).toBe(true);
  });

  it('says when a counted day is the first run judged again, and how old NASA’s file was at the samples', () => {
    const proof = station([day('2026-12-02', 360)], {
      amendment: {
        firstRunOn: '2026-12-02',
        seenBefore: { samples: 83, smallestKm: 0.04, largestKm: 1.09 },
        fileAgeHours: { smallest: 19.539283, largest: 43.464283 },
      },
    });
    expect(
      stationLine(proof, NOWHERE).text.endsWith(
        AMENDED +
          ' The day of 2 December 2026 is that first run, judged again under the amended rule.' +
          ' The counted samples lie 20 to 43 hours after NASA’s file was made, a longer prediction than the first rule allowed.',
      ),
    ).toBe(true);
    // A first run that is not a counted day is not called one.
    const other = station([day('2026-12-05', 360)], {
      amendment: { ...proof.amendment, fileAgeHours: null },
    });
    expect(stationLine(other, NOWHERE).text.endsWith(AMENDED)).toBe(true);
  });

  it('always says that the rule was amended after the first run', () => {
    for (const days of [[], [day('2026-12-02', 1)], [day('a', 1), day('b', 1), day('c', 1)]]) {
      const proof = station(
        days.map((each, index) => ({ ...each, date: `2026-12-0${String(index + 2)}` })),
      );
      expect(stationLine(proof, NOWHERE).text.endsWith(AMENDED)).toBe(true);
    }
  });
});

describe('the catalogue pipeline’s line', () => {
  it('states identical output from identical input and every row accounted for', () => {
    const line = pipelineLine(pipeline(), NOWHERE);
    expect(line.text).toBe(
      'The catalogue pipeline was run twice on the same raw files. All 10 of its output files came out identical, byte for byte. ' +
        'Of 29,437 element sets read, 29,401 are kept and 36 are set aside, each under a named rule; all 71,478 catalogue rows are kept. ' +
        'No row is unaccounted for.',
    );
    expect(line.miss).toBe(false);
  });

  it('words a file that differed between the runs as a miss', () => {
    const line = pipelineLine(pipeline({ filesDifferent: 2 }), NOWHERE);
    expect(line.text).toContain('A miss: 2 of its 10 output files differed between the two runs.');
    expect(line.text).not.toContain('identical');
    expect(line.miss).toBe(true);
  });

  it('words a row no rule explains as a miss', () => {
    const line = pipelineLine(pipeline({ elementSetsUnaccounted: 1 }), NOWHERE);
    expect(line.text).toContain('35 are set aside');
    expect(line.text.endsWith('A miss: 1 row is unaccounted for.')).toBe(true);
    expect(line.miss).toBe(true);
  });
});

describe('the three short lines of the main page', () => {
  const read = (line: { figure: string; sentence: string }): string =>
    `${line.figure} ${line.sentence}`;

  describe('the orbit model', () => {
    it('gives the cases that pass out of all and counts the one miss plainly', () => {
      const line = orbitSummary(orbit());
      expect(line.figure).toBe('32 of 33');
      expect(read(line)).toBe(
        '32 of 33 published test cases of the orbit model pass; 1 is a miss.',
      );
      expect(line.miss).toBe(true);
    });

    it('counts several misses', () => {
      const line = orbitSummary(orbit({ passed: 30, missedCases: [4, 17, 31] }));
      expect(read(line)).toBe(
        '30 of 33 published test cases of the orbit model pass; 3 are misses.',
      );
      expect(line.miss).toBe(true);
    });

    it('with every case passing says so and has no miss in it', () => {
      const line = orbitSummary(orbit({ passed: 33, missedCases: [] }));
      expect(read(line)).toBe('33 of 33 published test cases of the orbit model pass.');
      expect(line.miss).toBe(false);
    });
  });

  describe('the space station', () => {
    const SUBJECT = 'of comparison of the space station against NASA’s published trajectory';

    it('with no day yet says not complete and gives no difference', () => {
      const line = stationSummary(station([]));
      expect(line.figure).toBe('0 of 3 days');
      expect(read(line)).toBe(`0 of 3 days ${SUBJECT} so far, not complete.`);
      expect(line.miss).toBe(false);
    });

    it('with one day says not complete and gives the largest difference so far', () => {
      const line = stationSummary(station([day('2026-12-02', 3.709103)]));
      expect(read(line)).toBe(
        `1 of 3 days ${SUBJECT} so far, not complete; largest difference 3.7 km.`,
      );
      expect(line.miss).toBe(false);
    });

    it('with two days still says not complete, with the larger of the two differences', () => {
      const line = stationSummary(station([day('2026-12-02', 3.709103), day('2026-12-04', 5.26)]));
      expect(read(line)).toBe(
        `2 of 3 days ${SUBJECT} so far, not complete; largest difference 5.3 km.`,
      );
    });

    it('with three days inside the limit is complete, and says within the limit', () => {
      const line = stationSummary(
        station([day('2026-12-02', 3.7), day('2026-12-04', 5.26), day('2026-12-05', 2.1)]),
      );
      expect(read(line)).toBe(
        `3 of 3 days ${SUBJECT}; largest difference 5.3 km, within the 10 km limit.`,
      );
      expect(read(line)).not.toContain('not complete');
      expect(read(line)).not.toContain('so far');
      expect(line.miss).toBe(false);
    });

    it('with three days and samples beyond the limit is a miss, in that word', () => {
      const line = stationSummary(
        station([day('2026-12-02', 3.7), day('2026-12-04', 12.4, 2), day('2026-12-05', 2.1)]),
      );
      expect(read(line)).toBe(
        `3 of 3 days ${SUBJECT}; largest difference 12.4 km. A miss: 2 samples are further than the 10 km limit.`,
      );
      expect(line.miss).toBe(true);
    });

    it('says already, before it is complete, that a sample beyond the limit is a miss', () => {
      const line = stationSummary(station([day('2026-12-02', 11.2, 1)]));
      expect(read(line)).toBe(
        `1 of 3 days ${SUBJECT} so far, not complete; largest difference 11.2 km. A miss already: 1 sample is further than the 10 km limit.`,
      );
      expect(line.miss).toBe(true);
    });
  });

  describe('the catalogue', () => {
    it('states no row unaccounted for and identical output twice', () => {
      const line = pipelineSummary(pipeline());
      expect(line.figure).toBe('0 rows');
      expect(read(line)).toBe('0 rows unaccounted for; the pipeline gives identical output twice.');
      expect(line.miss).toBe(false);
    });

    it('words output that differed between two runs as a miss', () => {
      const line = pipelineSummary(pipeline({ filesDifferent: 2 }));
      expect(read(line)).toBe(
        '0 rows unaccounted for; a miss: 2 of the pipeline’s 10 output files differ between two runs.',
      );
      expect(read(line)).not.toContain('identical');
      expect(line.miss).toBe(true);
    });

    it('words a row no rule explains as a miss, element set or catalogue row alike', () => {
      const one = pipelineSummary(pipeline({ elementSetsUnaccounted: 1 }));
      expect(read(one)).toBe(
        '1 row unaccounted for, a miss; the pipeline gives identical output twice.',
      );
      expect(one.miss).toBe(true);
      const three = pipelineSummary(
        pipeline({ elementSetsUnaccounted: 1, catalogueRowsUnaccounted: 2 }),
      );
      expect(three.figure).toBe('3 rows');
      expect(three.miss).toBe(true);
    });
  });

  it('come in the order of the declared measures', () => {
    const lines = proofSummary({
      command: '',
      orbit: orbit(),
      station: station([]),
      pipeline: pipeline(),
      grid: { cellDegrees: 0.1, cells: 1, cellsWithoutName: 0, surfaceWithoutNameShare: 0 },
    });
    expect(lines.map((line) => line.key)).toEqual(['orbit', 'station', 'pipeline']);
  });
});

describe('the evidence links', () => {
  const figures = {
    command: 'x',
    orbit: orbit(),
    station: station([day('2026-12-02', 3.7)]),
    pipeline: pipeline(),
    grid: { cellDegrees: 0.1, cells: 100, cellsWithoutName: 1, surfaceWithoutNameShare: 0.008 },
  };

  it('are plain file names while the repository has no public address', () => {
    for (const line of proofLines(figures, NOWHERE)) {
      expect(line.links.length).toBeGreaterThan(0);
      for (const link of line.links) {
        expect(link.url).toBeNull();
        expect(link.path.startsWith('evidence/')).toBe(true);
      }
    }
  });

  it('are the file under the one base address once that is set', () => {
    const links = proofLines(figures, SOMEWHERE).flatMap((line) => line.links);
    expect(links.map((link) => link.url)).toEqual(
      links.map((link) => `https://files.example/main/${link.path}`),
    );
  });

  it('come in the order of the declared measures', () => {
    expect(proofLines(figures, NOWHERE).map((line) => line.title)).toEqual([
      'The orbit model',
      'The space station',
      'The catalogue',
    ]);
  });
});

describe('a list in words', () => {
  it('joins the last item with and', () => {
    expect(listWords([])).toBe('');
    expect(listWords(['a'])).toBe('a');
    expect(listWords(['a', 'b'])).toBe('a and b');
    expect(listWords(['a', 'b', 'c'])).toBe('a, b and c');
  });
});
