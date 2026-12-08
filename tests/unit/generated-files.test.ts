/**
 * Files a script writes from other files of the repository are what that
 * script gives now: the figures of "How we know it is right" and of the
 * method page from the evidence, and the drawings of the name and the icon
 * from the typeface.
 */
import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import type { MethodFigures } from '../../src/core/method-words.ts';
import type { ProofFigures } from '../../src/core/proof-words.ts';
import type { SnapshotMeta } from '../../src/core/snapshot.ts';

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

describe('the figures of the method page', () => {
  const figures = readJson('src/generated/method.json') as MethodFigures;
  const meta = readJson('data/snapshot/meta.json') as SnapshotMeta;

  it('count the bundled snapshot as the manifest does', () => {
    const { snapshot } = figures;
    const drawn = meta.counts.drawn_by_class;
    expect(snapshot.drawn).toBe(meta.counts.drawn);
    expect(snapshot.working).toBe(drawn.payload_working);
    expect(snapshot.junk).toBe(drawn.debris + drawn.rocket_body + drawn.payload_not_working);
    expect(snapshot.starlink).toBeGreaterThan(0);
    expect(snapshot.starlink).toBeLessThan(snapshot.working);
    expect(snapshot.since?.working).toBe(snapshot.working);
    expect((snapshot.since?.since ?? 0) * 2).toBeGreaterThanOrEqual(snapshot.working);
    expect(snapshot.elementsRetrievedUtc).toBe(meta.elements_retrieved_utc);
    expect(snapshot.lastLaunchDay).toBe(meta.catalogue_dates.last_launch);
    expect(snapshot.cities).toBe(meta.outputs['cities.csv']?.rows);
    expect(snapshot.catalogueRows).toBe(meta.counts.catalogued);
  });

  it('equal the frame-rate evidence, with what it was measured on', () => {
    const desk = readJson('evidence/frame-rate/desktop.json') as {
      measured_utc: string;
      system: string;
      browser: string;
      passes: boolean;
      misses: unknown[];
      runs: { cases: Record<string, { picturesPerSecond: number; longestFrameMs: number }> }[];
    };
    const cases = desk.runs.flatMap((run) => Object.values(run.cases));
    const { desktop, phone } = figures.frameRate;
    expect(desktop.measuredUtc).toBe(desk.measured_utc);
    expect(desktop.system).toBe(desk.system);
    expect(desktop.browser).toBe(desk.browser);
    expect(desktop.passes).toBe(desk.passes);
    expect(desktop.misses).toBe(desk.misses.length);
    expect(desktop.runs * desktop.casesPerRun).toBe(cases.length);
    expect(desktop.lowestPicturesPerSecond).toBe(
      Math.min(...cases.map((each) => each.picturesPerSecond)),
    );
    expect(desktop.longestFrameMs).toBe(Math.max(...cases.map((each) => each.longestFrameMs)));

    const handheld = readJson('evidence/phone/frame-rate.json') as {
      target_pictures_per_second: number;
      cases: { rate: number; scrollDown: { picturesPerSecond: number } }[];
    };
    expect(phone.targetPicturesPerSecond).toBe(handheld.target_pictures_per_second);
    expect(phone.rates.map((rate) => rate.rate)).toEqual(handheld.cases.map((row) => row.rate));
    expect(phone.rates.map((rate) => rate.rate)).toContain(phone.declaredRate);
    for (const [index, rate] of phone.rates.entries()) {
      expect(rate.lowestPicturesPerSecond).toBeLessThanOrEqual(
        handheld.cases[index]?.scrollDown.picturesPerSecond ?? -1,
      );
      expect(rate.underTarget > 0).toBe(
        rate.lowestPicturesPerSecond < phone.targetPicturesPerSecond,
      );
    }
  });

  it('equal the first-paint evidence, case by case', () => {
    for (const [which, path] of [
      ['desktop', 'evidence/first-paint/report.json'],
      ['phone', 'evidence/first-paint/phone.json'],
    ] as const) {
      const record = readJson(path) as {
        measured_utc: string;
        limits: unknown;
        cases: {
          compression: string;
          curtainShownRuns: number;
          worstSentenceMs: number;
          worstEarthMs: number;
          worstPointsMs: number;
          worstPointsLiveMs: number;
        }[];
      };
      const paint = figures.firstPaint[which];
      expect(paint.measuredUtc).toBe(record.measured_utc);
      expect(paint.limits).toEqual(record.limits);
      const figuresOf = (each: (typeof record.cases)[number]): (string | number)[] => [
        each.compression,
        each.curtainShownRuns,
        each.worstSentenceMs,
        each.worstEarthMs,
        each.worstPointsMs,
        each.worstPointsLiveMs,
      ];
      expect(paint.cases.map(figuresOf)).toEqual(record.cases.map(figuresOf));
      // The points are judged from when a visitor can see them, never from before the page is live.
      for (const each of paint.cases) {
        expect(each.worstPointsMs).toBeGreaterThanOrEqual(each.worstPointsLiveMs);
      }
    }
  });

  it('say of the published site when it was measured, and whether the curtain was up there', () => {
    const live = readJson('evidence/first-paint/live.json') as {
      measured_utc: string;
      limits: { throttled: { earthMs: number; pointsMs: number } };
      cases: {
        throttled: boolean;
        worstEarthMs: number;
        worstPointsMs: number;
        runs: { curtainShown?: boolean }[];
      }[];
    };
    const published = figures.firstPaint.published;
    expect(published.measuredUtc).toBe(live.measured_utc);
    expect(published.evidence).toBe('evidence/first-paint/live.md');
    expect(published.curtainShownRuns).toBe(
      live.cases.flatMap((each) => each.runs).filter((run) => run.curtainShown === true).length,
    );
    const slow = live.cases.find((each) => each.throttled);
    if (slow === undefined) throw new Error('The published measurement has no throttled case');
    // A miss of the Earth or of the points there is a miss here.
    if (
      slow.worstEarthMs > live.limits.throttled.earthMs ||
      slow.worstPointsMs > live.limits.throttled.pointsMs
    ) {
      expect(published.miss).toBe(true);
    }
  });

  it('say the same of each measurement of the published site kept from before the last one', () => {
    const kept = readdirSync(resolve(ROOT, 'evidence/first-paint'))
      .filter((name) => /^live-\d{4}-\d{2}-\d{2}\.json$/.test(name))
      .sort();
    const earlier = figures.firstPaint.publishedEarlier;
    expect(earlier.map((each) => each.evidence)).toEqual(
      kept.map((name) => `evidence/first-paint/${name.replace(/\.json$/, '.md')}`),
    );
    kept.forEach((name, at) => {
      const record = readJson(`evidence/first-paint/${name}`) as {
        measured_utc: string;
        limits: { throttled: { earthMs: number; pointsMs: number } };
        cases: {
          throttled: boolean;
          worstEarthMs: number;
          worstPointsMs: number;
          runs: { curtainShown?: boolean }[];
        }[];
      };
      const one = earlier[at];
      if (one === undefined) throw new Error(`No figures of ${name}`);
      // The file is named by the day it was measured, and is older than the last measurement.
      expect(name).toBe(`live-${record.measured_utc.slice(0, 10)}.json`);
      expect(one.measuredUtc).toBe(record.measured_utc);
      expect(one.measuredUtc < figures.firstPaint.published.measuredUtc).toBe(true);
      expect(one.curtainShownRuns).toBe(
        record.cases.flatMap((each) => each.runs).filter((run) => run.curtainShown === true).length,
      );
      const slow = record.cases.find((each) => each.throttled);
      if (slow === undefined) throw new Error(`${name} has no throttled case`);
      if (
        slow.worstEarthMs > record.limits.throttled.earthMs ||
        slow.worstPointsMs > record.limits.throttled.pointsMs
      ) {
        expect(one.miss).toBe(true);
      }
    });
  });

  it('name the libraries the site ships, as pinned, and every publisher of the raw data', () => {
    const packages = readJson('package.json') as { dependencies: Record<string, string> };
    expect(figures.libraries.map((library) => [library.name, library.version])).toEqual(
      Object.entries(packages.dependencies),
    );
    expect(figures.libraries.map((library) => library.name)).toContain('sql.js');
    for (const library of figures.libraries) expect(library.licence).toBe('MIT');
    const sources = readJson('data/raw/sources.json') as {
      publishers: Record<string, { terms: string }>;
      files: { publisher: string }[];
    };
    expect(figures.sources.map((source) => [source.publisher, source.terms])).toEqual(
      Object.entries(sources.publishers).map(([publisher, { terms }]) => [publisher, terms]),
    );
    expect(figures.sources.reduce((sum, source) => sum + source.files, 0)).toBe(
      sources.files.length,
    );
  });

  it('list every evidence file there is, and name ones that exist', () => {
    const under = (folder: string): string[] =>
      readdirSync(resolve(ROOT, folder), { withFileTypes: true })
        .flatMap((entry) =>
          entry.isDirectory() ? under(`${folder}/${entry.name}`) : [`${folder}/${entry.name}`],
        )
        .sort();
    expect([...figures.evidence]).toEqual(under('evidence'));
    for (const path of [
      figures.database.evidence,
      figures.frameRate.desktop.evidence,
      figures.frameRate.phone.evidence,
      figures.firstPaint.desktop.evidence,
      figures.firstPaint.phone.evidence,
    ]) {
      expect(figures.evidence).toContain(path);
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
