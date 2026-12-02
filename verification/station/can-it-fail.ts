/**
 * Shows that the comparison can fail, before it is trusted with a real day.
 *
 *   node verification/station/can-it-fail.ts
 *
 * The same saved pair of files is compared three times: as the tool does it,
 * with the frame conversion left out, and with the clock two seconds late.
 * The declared measure predicts the size of the last two (about 45 km and
 * about 15 km). The figures written are whatever comes out; nothing is
 * adjusted to meet the prediction. Writes evidence/station/can-it-fail.md.
 */
import { readFileSync } from 'node:fs';
import type { Fault } from './compare.ts';
import { computeDay, NO_PERSON_INPUTS } from './day.ts';
import {
  FIXTURE_ELEMENT_SETS,
  FIXTURE_TRAJECTORY,
  fixtureElementSetText,
  fixtureTrajectoryText,
} from './fixture.ts';
import { temeToJ2000 } from './frames.ts';
import { judgeMeasure, TOLERANCE_KM } from './measure.ts';
import { createStationPropagator } from './propagator.ts';
import { EVIDENCE_FOLDER, inRepository, orbitLibraryVersion, sha256, writeText } from './record.ts';
import { formatUtc, parseUtc } from './utc.ts';
import { length, subtract } from './vector.ts';
import { WORKED_EXAMPLE } from './worked-example.ts';

const COMMAND = 'node verification/station/can-it-fail.ts';

const cases: readonly { fault: Fault; name: string; predicted: string }[] = [
  { fault: 'none', name: 'As the tool does it', predicted: 'within 10 km' },
  {
    fault: 'skip_frame_conversion',
    name: 'Frame conversion left out',
    predicted: 'about 45 km',
  },
  { fault: 'clock_plus_2_s', name: 'Clock two seconds late', predicted: 'about 15 km' },
];

const trajectoryText = fixtureTrajectoryText();
const elementSetText = fixtureElementSetText();
const propagator = createStationPropagator(orbitLibraryVersion());

const lines: string[] = [];
lines.push('# Station comparison: can it fail?');
lines.push('');
lines.push(`Written by \`${COMMAND}\` at ${formatUtc(Date.now())}. Not edited by hand.`);
lines.push('');
lines.push(
  'A check that cannot fail proves nothing. The comparison is run here on a saved pair of files three times: correctly, and with each of the two faults the declared measure names. The predictions were written down before the comparison existed; the figures below are what came out.',
);
lines.push('');
lines.push('## Inputs');
lines.push('');
lines.push(
  `- Trajectory: \`${FIXTURE_TRAJECTORY}\`, SHA-256 \`${sha256(readFileSync(inRepository(FIXTURE_TRAJECTORY)))}\` (a partial copy of the publisher's file; its cut last line is not used).`,
);
lines.push(
  `- Element set: the row for catalogue number 25544 in \`${FIXTURE_ELEMENT_SETS}\`, SHA-256 of that file \`${sha256(readFileSync(inRepository(FIXTURE_ELEMENT_SETS)))}\`.`,
);
lines.push(`- Positions from: ${propagator.name}, version ${propagator.libraryVersion}.`);
lines.push(`- System: ${process.platform}-${process.arch}, Node ${process.version}.`);
lines.push('');
lines.push('## Result');
lines.push('');
lines.push(
  `| Case | Predicted | Samples | Smallest km | Median km | Largest km | Beyond ${TOLERANCE_KM} km | What the tool reports |`,
);
lines.push('| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |');

let header = '';
const outcomes: string[] = [];
const against: string[] = [];
for (const { fault, name, predicted } of cases) {
  const day = computeDay(trajectoryText, elementSetText, propagator, NO_PERSON_INPUTS, fault);
  const difference = day.summary.difference_km;
  if (!difference) throw new Error('the saved pair of files gave no sample');
  const verdict = judgeMeasure([
    {
      date: 'saved pair',
      trajectorySha256: 'saved pair',
      differencesKm: day.samples.map((sample) => sample.difference_km),
      // One day judged alone: its hours are compared with no other day's.
      sampleSpanMs: null,
      heldBecause: day.held_because,
    },
  ]).days[0];
  const result = verdict?.result ?? 'none';
  outcomes.push(result);
  lines.push(
    `| ${name} | ${predicted} | ${difference.count} | ${difference.smallest.toFixed(3)} | ${difference.median.toFixed(3)} | ${difference.largest.toFixed(3)} | ${day.samples_beyond_tolerance} | ${result} |`,
  );
  if (fault !== 'none') {
    against.push(
      `- ${name}: predicted ${predicted}; measured ${difference.smallest.toFixed(1)} to ${difference.largest.toFixed(1)} km, median ${difference.median.toFixed(1)} km.`,
    );
  }
  header = `Trajectory file created ${day.trajectory_header.creation_date} UTC; element set epoch ${day.element_set.epoch_utc} UTC; samples from ${day.samples[0]?.time_utc ?? ''} to ${day.samples[day.samples.length - 1]?.time_utc ?? ''} UTC, element set age ${day.summary.element_set_age_hours?.smallest.toFixed(2) ?? ''} to ${day.summary.element_set_age_hours?.largest.toFixed(2) ?? ''} hours.`;
}
lines.push('');
lines.push(header);
lines.push('');
lines.push(
  outcomes[0] === 'pass' && outcomes[1] === 'miss' && outcomes[2] === 'miss'
    ? 'Both faults are reported as a miss and the correct run as a pass: the comparison can fail.'
    : `NOT AS EXPECTED: the three cases gave ${outcomes.join(', ')}. The comparison is not shown to fail when it should.`,
);
lines.push('');
lines.push('Against the predictions, as measured:');
lines.push('');
lines.push(...against);
lines.push('');
lines.push(
  'The predictions are single figures and the measured faults are ranges. Leaving out the frame conversion turns the frame about one axis, so the displacement is largest where the station is far from that axis and smaller near it: the prediction describes the largest displacement, not every sample. A late clock moves the station along its track by its speed times the delay, which is nearly the same everywhere. What matters for the measure is the last two columns: every sample of both faulty runs is beyond the tolerance.',
);
lines.push('');
lines.push(
  'This saved pair is not one of the three days of the measure: it is a partial file, used here and in the tests only.',
);
lines.push('');
lines.push('## The frame conversion against its published worked example');
lines.push('');
const example = WORKED_EXAMPLE;
const exampleMs = parseUtc(example.utc);
const converted = temeToJ2000(example.temePositionKm, exampleMs, example.ttMinusUtcS);
const geometric = temeToJ2000(
  example.temePositionKm,
  exampleMs,
  example.ttMinusUtcS,
  'geometric_only',
);
const metres = (km: number): string => (km * 1000).toFixed(4);
lines.push(`${example.source}`);
lines.push('');
lines.push('| Conversion | Distance from the published J2000 position, metres |');
lines.push('| --- | ---: |');
lines.push(
  `| As the tool does it | ${metres(length(subtract(converted, example.j2000PositionKm)))} |`,
);
lines.push(
  `| With only the first term of the equinox angle | ${metres(length(subtract(geometric, example.j2000PositionKm)))} |`,
);
lines.push(
  `| Left out altogether | ${metres(length(subtract(example.temePositionKm, example.j2000PositionKm)))} |`,
);
lines.push('');
lines.push(
  'The example is from 2004; the gap between the two frames grows with the years since 2000, which is why leaving the conversion out costs more in the table above than here.',
);
lines.push('');

writeText(`${EVIDENCE_FOLDER}/can-it-fail.md`, lines.join('\n'));
console.log(lines.join('\n'));
