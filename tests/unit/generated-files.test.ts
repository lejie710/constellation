/**
 * Files a script writes from other files of the repository are what that
 * script gives now: the figures of "How we know it is right" from the
 * evidence, and the drawings of the name and the icon from the typeface.
 */
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { ProofFigures } from '../../src/core/proof-words.ts';

const ROOT = resolve(import.meta.dirname, '../..');
const readJson = (path: string): unknown => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));
const run = (tool: string): string =>
  execFileSync(process.execPath, [resolve(ROOT, tool), '--check'], { cwd: ROOT, encoding: 'utf8' });

describe('the figures of the proof section', () => {
  const figures = readJson('src/generated/proof.json') as ProofFigures;

  it('are what the evidence files give now', () => {
    expect(run('tools/write-proof.mjs')).toContain('CHECK OK');
  });

  it('equal the orbit model’s evidence for the path the site’s own code takes', () => {
    const cases = readJson('evidence/orbit-model/cases.json') as {
      site_code_path: { totals: { cases: number; passed: number; missedCases: number[] } };
    };
    expect(figures.orbit.cases).toBe(cases.site_code_path.totals.cases);
    expect(figures.orbit.passed).toBe(cases.site_code_path.totals.passed);
    expect(figures.orbit.missedCases).toEqual(cases.site_code_path.totals.missedCases);
  });

  it('equal each day’s evidence of the station comparison', () => {
    for (const day of figures.station.days) {
      const record = readJson(`evidence/station/${day.date}.json`) as {
        computation: { samples: unknown[]; summary: { difference_km: { largest: number } } };
      };
      expect(day.samples).toBe(record.computation.samples.length);
      expect(day.largestKm).toBe(record.computation.summary.difference_km.largest);
    }
    expect(figures.station.daysCounted).toBe(
      figures.station.days.filter((day) => day.counted).length,
    );
  });

  it('equal the pipeline’s evidence of repeatability and accounting', () => {
    const repeat = readJson('evidence/pipeline/repeatability.json') as {
      files_compared: number;
      differences_between_runs: number;
    };
    const accounting = readJson('evidence/pipeline/accounting.json') as {
      element_sets: { rows_read: number; rows_kept: number; unaccounted: number };
    };
    expect(figures.pipeline.filesCompared).toBe(repeat.files_compared);
    expect(figures.pipeline.filesDifferent).toBe(repeat.differences_between_runs);
    expect(figures.pipeline.elementSetsRead).toBe(accounting.element_sets.rows_read);
    expect(figures.pipeline.elementSetsKept).toBe(accounting.element_sets.rows_kept);
    expect(figures.pipeline.elementSetsUnaccounted).toBe(accounting.element_sets.unaccounted);
  });

  it('name evidence files that exist', () => {
    const paths = [
      figures.orbit.evidence,
      figures.orbit.diagnosis,
      figures.station.evidence,
      figures.pipeline.evidence,
      figures.pipeline.accountingEvidence,
    ];
    for (const path of paths) {
      expect(path).not.toBeNull();
      expect(readFileSync(resolve(ROOT, path ?? '')).length).toBeGreaterThan(0);
    }
  });
});

describe('the drawings of the name and the icon', () => {
  it('are what the script gives from the shipped typeface', () => {
    expect(run('tools/draw-logo.mjs')).toContain('CHECK OK');
  });

  it('draw the name’s letters in the colour of the text around them and its one point in amber', () => {
    const wordmark = readFileSync(resolve(ROOT, 'src/assets/wordmark.svg'), 'utf8');
    expect(wordmark.match(/<path /g)).toHaveLength(2);
    expect(wordmark).toContain('<path fill="currentColor"');
    expect(wordmark).toContain('<path fill="#ffb24d"');
    expect(wordmark).not.toContain('<text');
  });
});
