/**
 * "How we know it is right": one line for each declared measure, composed
 * from the figures of the evidence files. Each exists twice: in full, for the
 * method page, and as a figure with one sentence, for the main page's foot.
 *
 * The figures arrive in `src/generated/proof.json`, which
 * `tools/write-proof.mjs` writes from `evidence/`; none is typed here. A
 * result outside its limit is worded as a miss, and a measure that is not
 * complete says so.
 */
import { formatCount, formatUtcDate } from './phrases.ts';
import { repositoryFileUrl, PUBLISHED_AT, type PublishedAt } from './published.ts';

/** The orbit model against its published verification cases. */
export interface OrbitProof {
  readonly cases: number;
  readonly passed: number;
  /** The numbers of the cases that missed, as the published test set counts them. */
  readonly missedCases: readonly number[];
  readonly positionToleranceM: number;
  readonly velocityToleranceMmS: number;
  /**
   * The cases whose miss was examined and found to be this: the reference
   * file's line for the case repeats the last line of the case before it.
   */
  readonly referenceRepeatsPreviousCase: readonly number[];
  readonly evidence: string;
  readonly diagnosis: string | null;
}

/** One day of the space station comparison. */
export interface StationDay {
  /** UTC date of the run, `YYYY-MM-DD`. */
  readonly date: string;
  readonly counted: boolean;
  readonly samples: number;
  readonly largestKm: number | null;
  readonly beyondTolerance: number;
}

/** The space station against NASA's published trajectory. */
export interface StationProof {
  readonly daysRequired: number;
  readonly daysCounted: number;
  readonly samplesCounted: number;
  readonly toleranceKm: number;
  /** `incomplete` until enough days exist; then `pass` or `miss`. */
  readonly result: 'incomplete' | 'pass' | 'miss';
  /** Samples beyond the limit on the counted days. */
  readonly beyondToleranceCounted: number;
  /** The largest difference on the counted days, or null without a sample. */
  readonly largestKm: number | null;
  readonly days: readonly StationDay[];
  /** The day one condition of the rule was changed, `YYYY-MM-DD`. */
  readonly amendedOn: string;
  /** What the amendment costs, stated wherever the result is shown. */
  readonly amendment: StationAmendment;
  readonly evidence: string;
}

/** The facts of the one change made to the measure after it was declared, as the evidence records them. */
export interface StationAmendment {
  /** The day of the first run, which gave no sample under the first rule, `YYYY-MM-DD`. */
  readonly firstRunOn: string;
  /** The comparison outside the measure that had been seen before the change. */
  readonly seenBefore: {
    readonly samples: number;
    readonly smallestKm: number;
    readonly largestKm: number;
  };
  /**
   * How long after NASA's file was made the counted samples lie, in hours:
   * the smallest and the largest over the counted days. Null without a sample.
   */
  readonly fileAgeHours: { readonly smallest: number; readonly largest: number } | null;
}

/** The catalogue pipeline: repeatability and the accounting of rows. */
export interface PipelineProof {
  readonly filesCompared: number;
  readonly filesDifferent: number;
  readonly elementSetsRead: number;
  readonly elementSetsKept: number;
  readonly elementSetsUnaccounted: number;
  readonly catalogueRowsRead: number;
  readonly catalogueRowsKept: number;
  readonly catalogueRowsUnaccounted: number;
  readonly evidence: string;
  readonly accountingEvidence: string;
}

/** The place grid, as the pipeline's accounting counts it. */
export interface GridFigures {
  readonly cellDegrees: number;
  readonly cells: number;
  readonly cellsWithoutName: number;
  /** The share of the Earth's surface those cells cover, 0 to 1: a cell near a pole is smaller than one at the equator. */
  readonly surfaceWithoutNameShare: number;
}

/** `src/generated/proof.json`. */
export interface ProofFigures {
  readonly command: string;
  readonly orbit: OrbitProof;
  readonly station: StationProof;
  readonly pipeline: PipelineProof;
  readonly grid: GridFigures;
}

/** A link of a proof line: its words, the file inside the repository, and its address once there is one. */
export interface ProofLink {
  readonly words: string;
  readonly path: string;
  readonly url: string | null;
}

/** One line of the section. */
export interface ProofLine {
  readonly title: string;
  readonly text: string;
  /** True when the line states a miss. */
  readonly miss: boolean;
  readonly links: readonly ProofLink[];
}

export const PROOF_HEADING = 'How we know it is right';

/** The one line under the three: what a limit is and what happens outside it. */
export const PROOF_NOTE =
  'Each limit was written down before measuring. A result outside its limit is printed as a miss.';

/** A whole number as a word where it begins a sentence, up to twelve. */
const NUMBER_WORDS = [
  'None',
  'One',
  'Two',
  'Three',
  'Four',
  'Five',
  'Six',
  'Seven',
  'Eight',
  'Nine',
  'Ten',
  'Eleven',
  'Twelve',
] as const;
const numberWord = (count: number): string => NUMBER_WORDS[count] ?? formatCount(count);

/** "a", "a and b", "a, b and c". */
export function listWords(items: readonly string[]): string {
  if (items.length <= 1) return items[0] ?? '';
  return `${items.slice(0, -1).join(', ')} and ${items[items.length - 1] ?? ''}`;
}

/** A distance in kilometres to one decimal place: "3.7 km". */
const km = (value: number): string => `${value.toFixed(1)} km`;

const metres = (count: number): string =>
  count === 1 ? '1 metre' : `${formatCount(count)} metres`;
const millimetres = (count: number): string =>
  count === 1 ? '1 millimetre' : `${formatCount(count)} millimetres`;

/** An evidence day as the page writes a date: "2 December 2026". */
const dayWords = (isoDay: string): string => formatUtcDate(Date.parse(`${isoDay}T00:00:00Z`));

const link = (words: string, path: string, published: PublishedAt): ProofLink => ({
  words,
  path,
  url: repositoryFileUrl(path, published),
});

/** The orbit model's line. */
export function orbitLine(proof: OrbitProof, published: PublishedAt = PUBLISHED_AT): ProofLine {
  const missed = proof.missedCases.length;
  const within = `within ${metres(proof.positionToleranceM)} and ${millimetres(proof.velocityToleranceMmS)} a second of the published values`;
  let text =
    'The orbit model was run on its published verification cases, through the same code the site uses. ';
  if (missed === 0) {
    text += `All ${formatCount(proof.cases)} came out ${within}.`;
  } else {
    text += `${formatCount(proof.passed)} of ${formatCount(proof.cases)} came out ${within}. `;
    const named = `case${missed === 1 ? '' : 's'} ${listWords(proof.missedCases.map(String))}`;
    const explained = proof.missedCases.every((index) =>
      proof.referenceRepeatsPreviousCase.includes(index),
    );
    text += missed === 1 ? `One is a miss: ${named}` : `${numberWord(missed)} are misses: ${named}`;
    text += explained
      ? missed === 1
        ? ', where the reference file’s one line repeats the last line of the case before it.'
        : ', where the reference file’s one line repeats the last line of the case before.'
      : '.';
  }
  const links = [link('Evidence: the cases, one by one', proof.evidence, published)];
  if (missed > 0 && proof.diagnosis !== null) {
    links.push(link('Evidence: the miss, examined', proof.diagnosis, published));
  }
  return { title: 'The orbit model', text, miss: missed > 0, links };
}

/**
 * What the amendment of the station's measure costs, said beside the result:
 * the condition was removed after a first run, something outside the measure
 * had been seen by then, the first run is counted again under the new rule
 * when it is, and how old NASA's file was at the counted samples.
 */
export function amendmentWords(proof: StationProof): string {
  const { firstRunOn, seenBefore, fileAgeHours } = proof.amendment;
  let text =
    ` One condition of the rule was amended on ${dayWords(proof.amendedOn)}: it was removed after the first run gave no sample under it.` +
    ` A comparison outside the measure had been seen by then: ${formatCount(seenBefore.samples)} samples, ${String(seenBefore.smallestKm)} to ${String(seenBefore.largestKm)} km.`;
  if (proof.days.some((day) => day.counted && day.date === firstRunOn))
    text += ` The day of ${dayWords(firstRunOn)} is that first run, judged again under the amended rule.`;
  if (fileAgeHours !== null)
    text += ` The counted samples lie ${String(Math.round(fileAgeHours.smallest))} to ${String(Math.round(fileAgeHours.largest))} hours after NASA’s file was made, a longer prediction than the first rule allowed.`;
  return text;
}

/** The space station's line. */
export function stationLine(proof: StationProof, published: PublishedAt = PUBLISHED_AT): ProofLine {
  const counted = proof.days.filter((day) => day.counted);
  const days = listWords(counted.map((day) => dayWords(day.date)));
  const limit = `the limit, written down before measuring, is ${km(proof.toleranceKm).replace('.0', '')}`;
  const figures =
    proof.largestKm === null
      ? ''
      : `${formatCount(proof.samplesCounted)} ${proof.samplesCounted === 1 ? 'sample' : 'samples'}, the largest difference ${km(proof.largestKm)}; ${limit}`;
  const beyond = proof.beyondToleranceCounted;
  const beyondWords = `${formatCount(beyond)} ${beyond === 1 ? 'sample is' : 'samples are'} further than the limit`;
  let text =
    'The space station’s computed position is compared against NASA’s published ISS trajectory, a prediction and not a measurement, ' +
    `on ${numberWord(proof.daysRequired).toLowerCase()} different days. `;
  let miss = false;
  if (proof.result === 'incomplete') {
    text += `${formatCount(proof.daysCounted)} of ${formatCount(proof.daysRequired)} days so far: not complete.`;
    if (figures !== '') text += ` On ${days}: ${figures}.`;
    if (beyond > 0) {
      miss = true;
      text += ` ${beyondWords.replace(/^./, (c) => c.toUpperCase())} already, so this will be a miss.`;
    }
  } else if (proof.result === 'pass') {
    text += `All ${formatCount(proof.daysCounted)} days are in: ${figures}. Every sample is within it.`;
  } else {
    miss = true;
    text += `All ${formatCount(proof.daysCounted)} days are in: ${figures}. A miss: ${beyondWords}.`;
  }
  text += amendmentWords(proof);
  return {
    title: 'The space station',
    text,
    miss,
    links: [link('Evidence: every sample compared', proof.evidence, published)],
  };
}

/** The catalogue pipeline's line. */
export function pipelineLine(
  proof: PipelineProof,
  published: PublishedAt = PUBLISHED_AT,
): ProofLine {
  const repeatable = proof.filesDifferent === 0;
  const unaccounted = proof.elementSetsUnaccounted + proof.catalogueRowsUnaccounted;
  const setAside = proof.elementSetsRead - proof.elementSetsKept - proof.elementSetsUnaccounted;
  let text = 'The catalogue pipeline was run twice on the same raw files. ';
  text += repeatable
    ? `All ${formatCount(proof.filesCompared)} of its output files came out identical, byte for byte. `
    : `A miss: ${formatCount(proof.filesDifferent)} of its ${formatCount(proof.filesCompared)} output files differed between the two runs. `;
  text +=
    `Of ${formatCount(proof.elementSetsRead)} element sets read, ${formatCount(proof.elementSetsKept)} are kept and ` +
    `${formatCount(setAside)} are set aside, each under a named rule; all ${formatCount(proof.catalogueRowsRead)} catalogue rows are kept. `;
  text +=
    unaccounted === 0
      ? 'No row is unaccounted for.'
      : `A miss: ${formatCount(unaccounted)} ${unaccounted === 1 ? 'row is' : 'rows are'} unaccounted for.`;
  return {
    title: 'The catalogue',
    text,
    miss: !repeatable || unaccounted > 0,
    links: [
      link('Evidence: both runs, file by file', proof.evidence, published),
      link('Evidence: every row, rule by rule', proof.accountingEvidence, published),
    ],
  };
}

/**
 * One short line of the main page's foot: a figure and the one sentence it
 * begins. Read together they are one sentence: "32 of 33 published test
 * cases of the orbit model pass; 1 is a miss."
 */
export interface ProofSummaryLine {
  readonly key: 'orbit' | 'station' | 'pipeline';
  readonly figure: string;
  readonly sentence: string;
  /** True when the line states a miss. */
  readonly miss: boolean;
}

/** The orbit model in one line: the cases that pass out of all, and the misses counted plainly. */
export function orbitSummary(proof: OrbitProof): ProofSummaryLine {
  const missed = proof.missedCases.length;
  return {
    key: 'orbit',
    figure: `${formatCount(proof.passed)} of ${formatCount(proof.cases)}`,
    sentence:
      'published test cases of the orbit model pass' +
      (missed === 0
        ? '.'
        : `; ${formatCount(missed)} ${missed === 1 ? 'is a miss' : 'are misses'}.`),
    miss: missed > 0,
  };
}

/** The space station in one line: the days so far, "not complete" until all are in, and the largest difference. */
export function stationSummary(proof: StationProof): ProofSummaryLine {
  const limit = `the ${km(proof.toleranceKm).replace('.0', '')} limit`;
  const beyond = proof.beyondToleranceCounted;
  const beyondWords = `${formatCount(beyond)} ${beyond === 1 ? 'sample is' : 'samples are'} further than ${limit}`;
  const largest = proof.largestKm === null ? '' : `; largest difference ${km(proof.largestKm)}`;
  let sentence = 'of comparison of the space station against NASA’s published trajectory';
  let miss = false;
  if (proof.result === 'incomplete') {
    sentence += ` so far, not complete${largest}.`;
    if (beyond > 0) {
      miss = true;
      sentence += ` A miss already: ${beyondWords}.`;
    }
  } else if (proof.result === 'pass') {
    sentence += `${largest}, within ${limit}.`;
  } else {
    miss = true;
    sentence += `${largest}. A miss: ${beyondWords}.`;
  }
  return {
    key: 'station',
    figure: `${formatCount(proof.daysCounted)} of ${formatCount(proof.daysRequired)} days`,
    sentence,
    miss,
  };
}

/** The catalogue pipeline in one line: the rows no rule explains, and whether two runs gave the same output. */
export function pipelineSummary(proof: PipelineProof): ProofSummaryLine {
  const unaccounted = proof.elementSetsUnaccounted + proof.catalogueRowsUnaccounted;
  const repeatable = proof.filesDifferent === 0;
  return {
    key: 'pipeline',
    figure: `${formatCount(unaccounted)} ${unaccounted === 1 ? 'row' : 'rows'}`,
    sentence:
      (unaccounted === 0 ? 'unaccounted for; ' : 'unaccounted for, a miss; ') +
      (repeatable
        ? 'the pipeline gives identical output twice.'
        : `a miss: ${formatCount(proof.filesDifferent)} of the pipeline’s ${formatCount(proof.filesCompared)} output files differ between two runs.`),
    miss: !repeatable || unaccounted > 0,
  };
}

/** The three short lines of the main page's foot, in the order of the declared measures. */
export function proofSummary(figures: ProofFigures): readonly ProofSummaryLine[] {
  return [
    orbitSummary(figures.orbit),
    stationSummary(figures.station),
    pipelineSummary(figures.pipeline),
  ];
}

/** The three lines in full, in the order of the declared measures. */
export function proofLines(
  figures: ProofFigures,
  published: PublishedAt = PUBLISHED_AT,
): readonly ProofLine[] {
  return [
    orbitLine(figures.orbit, published),
    stationLine(figures.station, published),
    pipelineLine(figures.pipeline, published),
  ];
}
