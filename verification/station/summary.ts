/**
 * Writes evidence/station/summary.md from the evidence files of the days.
 * Every figure in it is copied from those files by this code.
 */
import type { Summary } from './compare.ts';
import {
  amendmentParagraphs,
  DAYS_REQUIRED,
  judgeMeasure,
  MIN_SAMPLES_IN_ALL,
  MIN_SAMPLES_PER_DAY,
  TOLERANCE_KM,
  WINDOW_HOURS,
  type DayForVerdict,
  type MeasureVerdict,
} from './measure.ts';
import type { DayRecord } from './record.ts';
import { parseUtc } from './utc.ts';

/** What the verdict needs from a day's evidence file. */
export function dayForVerdict(record: DayRecord): DayForVerdict {
  const computation = record.computation;
  const sampleTimesMs = computation
    ? computation.samples.map((sample) => parseUtc(sample.time_utc))
    : [];
  return {
    date: record.date,
    trajectorySha256: record.inputs.trajectory?.sha256 ?? `no trajectory file on ${record.date}`,
    differencesKm: computation ? computation.samples.map((sample) => sample.difference_km) : [],
    sampleSpanMs:
      sampleTimesMs.length === 0 ? null : [Math.min(...sampleTimesMs), Math.max(...sampleTimesMs)],
    heldBecause: [
      ...(record.no_result === null ? [] : [`no result: ${record.no_result}`]),
      ...(computation ? computation.held_because : []),
    ],
  };
}

export function judgeRecords(records: readonly DayRecord[]): MeasureVerdict {
  return judgeMeasure(records.map(dayForVerdict));
}

function km(value: number): string {
  return value.toFixed(3);
}

function range(summary: Summary | null, digits: number): string {
  if (!summary) return 'none';
  return `${summary.smallest.toFixed(digits)} to ${summary.largest.toFixed(digits)}`;
}

/** Smallest, median and largest, in that order. */
function spread(summary: Summary | null, digits: number): string {
  if (!summary) return 'none';
  return `${summary.smallest.toFixed(digits)} / ${summary.median.toFixed(digits)} / ${summary.largest.toFixed(digits)}`;
}

/**
 * The earlier days, in the order given, that fetched the same trajectory file
 * as the day at `index`: NASA had not replaced the file between the runs.
 */
export function earlierDaysWithTheSameFile(records: readonly DayRecord[], index: number): string[] {
  const sha = records[index]?.inputs.trajectory?.sha256 ?? null;
  if (sha === null) return [];
  return records
    .slice(0, index)
    .filter((record) => record.inputs.trajectory?.sha256 === sha)
    .map((record) => record.date);
}

function row(cells: readonly string[]): string {
  return `| ${cells.join(' | ')} |`;
}

/** The text of summary.md. */
export function summaryMarkdown(records: readonly DayRecord[], command: string): string {
  const verdict = judgeRecords(records);
  const lines: string[] = [];

  lines.push('# Station comparison: summary');
  lines.push('');
  lines.push(
    `Written by \`${command}\` from the evidence files of the days in this folder. Not edited by hand.`,
  );
  lines.push('');
  lines.push(
    "The station's position computed from its published element set, compared against NASA's published ISS trajectory at the trajectory's own times. The trajectory is NASA's prediction, not a measurement, and this covers one object in one low orbit.",
  );
  lines.push('');
  lines.push('## Where the measure stands');
  lines.push('');
  lines.push(`**${verdict.statement}.**`);
  lines.push('');
  lines.push(
    `The measure, as amended (see the next section): every sample within ${TOLERANCE_KM} km; at least ${MIN_SAMPLES_PER_DAY} samples on each of ${DAYS_REQUIRED} different days; at least ${MIN_SAMPLES_IN_ALL} in all; each sample within ${WINDOW_HOURS} hours of the element set's epoch, and not after a manoeuvre the trajectory file lists. A day is one run; it counts with a trajectory file and with sample hours that no earlier counted day used.`,
  );
  lines.push('');
  lines.push(
    `Days counted: ${verdict.daysCounted}. Samples on counted days: ${verdict.samplesCounted}. Samples beyond ${TOLERANCE_KM} km on any day, counted or not: ${verdict.days.reduce((sum, day) => sum + day.beyondTolerance, 0)}.`,
  );
  const withoutSiteCode = records.filter((record) => !record.propagator.uses_site_code);
  if (withoutSiteCode.length > 0) {
    lines.push('');
    lines.push(
      `Not computed with the site's own propagation module: ${withoutSiteCode.map((record) => record.date).join(', ')}. These days are to be computed again from their saved raw files (docs/station.md, section 5).`,
    );
  }
  lines.push('');
  lines.push('## The rule was amended after the first run');
  for (const paragraph of amendmentParagraphs()) {
    lines.push('');
    lines.push(paragraph);
  }
  lines.push('');
  lines.push('## Each day');
  lines.push('');
  lines.push(
    row([
      'Run date (UTC)',
      'Counted',
      'Samples',
      'Largest km',
      'Median km',
      'Smallest km',
      `Beyond ${TOLERANCE_KM} km`,
      'Element set age, hours',
      'Trajectory file age, hours: smallest / median / largest',
      'Result',
    ]),
  );
  lines.push(row(['---', '---', '---:', '---:', '---:', '---:', '---:', '---', '---', '---']));
  records.forEach((record, index) => {
    const day = verdict.days[index];
    const summary = record.computation?.summary ?? null;
    const difference = summary?.difference_km ?? null;
    lines.push(
      row([
        record.date,
        day?.counted ? 'yes' : 'no',
        String(day?.samples ?? 0),
        difference ? km(difference.largest) : 'none',
        difference ? km(difference.median) : 'none',
        difference ? km(difference.smallest) : 'none',
        String(day?.beyondTolerance ?? 0),
        range(summary?.element_set_age_hours ?? null, 2),
        spread(summary?.trajectory_file_age_hours ?? null, 2),
        day?.result ?? 'none',
      ]),
    );
  });
  lines.push('');
  lines.push(
    `Element set age is the sample time minus the element set epoch; a negative age is a sample before the epoch. Trajectory file age is the sample time minus the file's creation time: how far ahead of its making NASA's file is predicting at the sample. Result is \`pass\` when every sample of the day is within ${TOLERANCE_KM} km, \`miss\` when one is not, \`none\` without samples.`,
  );

  for (const [index, record] of records.entries()) {
    const day = verdict.days[index];
    const computation = record.computation;
    lines.push('');
    lines.push(`## ${record.date}`);
    lines.push('');
    lines.push(`Evidence file: \`evidence/station/${record.date}.json\`.`);
    lines.push('');
    if (day && !day.counted) {
      lines.push(`Not counted: ${day.notCountedBecause.join('; ')}.`);
      lines.push('');
    }
    const sameFileAs = earlierDaysWithTheSameFile(records, index);
    if (sameFileAs.length > 0) {
      lines.push(
        `NASA's file was unchanged: this run fetched the same trajectory file, byte for byte, as the run of ${sameFileAs.join(' and of ')}. The days that share it compare different element sets against the same NASA prediction, not against a new one.`,
      );
      lines.push('');
    }
    const trajectory = record.inputs.trajectory;
    const elementSet = record.inputs.element_set;
    lines.push(row(['Input', 'Fetched (UTC)', 'Status', 'Bytes', 'SHA-256', 'Saved as']));
    lines.push(row(['---', '---', '---', '---:', '---', '---']));
    for (const [name, input] of [
      ['NASA ISS trajectory', trajectory],
      ['Element set for 25544', elementSet],
    ] as const) {
      lines.push(
        row([
          name,
          input?.started_utc ?? 'not requested',
          input?.status === null || input === null ? 'none' : String(input.status),
          input?.bytes === null || input === null ? 'none' : String(input.bytes),
          input?.sha256 ? `\`${input.sha256}\`` : 'none',
          input?.saved_as ? `\`${input.saved_as}\`` : 'none',
        ]),
      );
    }
    if (!computation) continue;
    const header = computation.trajectory_header;
    lines.push('');
    lines.push(
      `Trajectory file created ${header.creation_date} UTC, ${header.state_vectors} state vectors. Element set epoch ${computation.element_set.epoch_utc} UTC. Positions from: ${record.propagator.name}, version ${record.propagator.library_version}.`,
    );
    lines.push('');
    if (header.events.length === 0) {
      lines.push('The trajectory file lists no event and no manoeuvre in its header.');
    } else {
      lines.push(
        `The trajectory file lists ${header.events.length} event(s), ${header.manoeuvres_listed} with a velocity change (manoeuvres):`,
      );
      lines.push('');
      for (const event of header.events) {
        lines.push(
          `- ${event.name}, ${event.time_utc}, ${event.delta_v_m_s} m/s${event.is_manoeuvre ? ' (manoeuvre)' : ''}`,
        );
      }
    }
    if (header.unrecognised_comments.length > 0) {
      lines.push('');
      lines.push(
        `Header comment lines the tool did not recognise (${computation.person_inputs.accept_comments ? 'read and accepted by a person' : 'to be read by a person'}):`,
      );
      lines.push('');
      for (const comment of header.unrecognised_comments) lines.push(`- \`${comment}\``);
    }
    if (computation.person_inputs.manoeuvres.length > 0) {
      lines.push('');
      lines.push(
        'Manoeuvre times supplied by a person, each with the header line it was read from:',
      );
      lines.push('');
      for (const manoeuvre of computation.person_inputs.manoeuvres) {
        lines.push(`- ${manoeuvre.time_utc}, read from \`${manoeuvre.read_from_comment}\``);
      }
    }
    const selection = computation.selection;
    lines.push('');
    lines.push(
      `Sample selection: ${selection.statesInFile} state vectors in the file; ${selection.withinWindowOfEpoch} within ${WINDOW_HOURS} hours of the epoch; ${selection.removedAsAfterAManoeuvre} removed as later than a listed manoeuvre; ${selection.selected} samples. The element set epoch is ${selection.epoch_minus_creation_hours.toFixed(1)} hours after the file's creation time.`,
    );
    const parts = computation.summary;
    if (parts.difference_km) {
      lines.push('');
      lines.push(row(['Part of the difference', 'Smallest km', 'Median km', 'Largest km']));
      lines.push(row(['---', '---:', '---:', '---:']));
      for (const [name, part] of [
        ['Distance', parts.difference_km],
        ['Radial', parts.radial_km],
        ['Along-track', parts.along_track_km],
        ['Cross-track', parts.cross_track_km],
      ] as const) {
        if (part) lines.push(row([name, km(part.smallest), km(part.median), km(part.largest)]));
      }
      const fileAge = parts.trajectory_file_age_hours;
      if (fileAge) {
        lines.push('');
        lines.push(
          `Trajectory file age at the samples: smallest ${fileAge.smallest.toFixed(2)} hours, median ${fileAge.median.toFixed(2)} hours, largest ${fileAge.largest.toFixed(2)} hours.`,
        );
      }
      lines.push('');
      lines.push(
        row([
          'Sample time (UTC)',
          'Element set age h',
          'File age h',
          'Distance km',
          'Radial km',
          'Along km',
          'Cross km',
        ]),
      );
      lines.push(row(['---', '---:', '---:', '---:', '---:', '---:', '---:']));
      for (const sample of computation.samples) {
        lines.push(
          row([
            sample.time_utc,
            sample.element_set_age_hours.toFixed(2),
            sample.trajectory_file_age_hours.toFixed(2),
            km(sample.difference_km),
            km(sample.radial_km),
            km(sample.along_track_km),
            km(sample.cross_track_km),
          ]),
        );
      }
    }
  }
  lines.push('');
  return lines.join('\n');
}
