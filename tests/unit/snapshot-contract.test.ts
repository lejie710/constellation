/**
 * The snapshot contract of `src/core/snapshot.ts` against the snapshot the
 * pipeline wrote into `data/snapshot/`. The pipeline and the site share no
 * code, so this test is what keeps the site's description of the files in
 * step with the files.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
  CATALOGUE_COLUMNS,
  DRAWN_COLUMNS,
  ELEMENT_ORBIT_COLUMNS,
  HISTORY_COLUMNS,
  SNAPSHOT_FILES,
  SNAPSHOT_SCHEMA_VERSION,
  type SnapshotAccounting,
  type SnapshotAnswers,
  type SnapshotMeta,
} from '../../src/core/snapshot.ts';
import { ELEMENT_SET_COLUMNS, type ObjectClass } from '../../src/core/types.ts';

const FOLDER = resolve(import.meta.dirname, '../../data/snapshot');
const read = (name: string): string => readFileSync(resolve(FOLDER, name), 'utf8');
const headerOf = (name: string): string[] => (read(name).split('\n')[0] ?? '').split(',');
const rowsOf = (name: string): number => read(name).split('\n').length - 2;
const json = <T>(name: string): T => JSON.parse(read(name)) as T;

const OBJECT_CLASSES: readonly ObjectClass[] = [
  'payload_working',
  'payload_not_working',
  'payload_status_not_recorded',
  'rocket_body',
  'debris',
  'unknown',
];

describe('the snapshot contract', () => {
  it('names exactly the files the pipeline wrote', () => {
    const written = readdirSync(FOLDER).filter((name) => !name.startsWith('.'));
    expect(written.sort()).toEqual(Object.values(SNAPSHOT_FILES).sort());
  });

  it('gives each table the columns its file has, in order', () => {
    expect(headerOf(SNAPSHOT_FILES.elements)).toEqual([...ELEMENT_SET_COLUMNS]);
    // The two column-by-column files: the orbit columns in the first, every other in the second.
    const inOrbitFile = (name: string): boolean =>
      (ELEMENT_ORBIT_COLUMNS as readonly string[]).includes(name);
    expect(headerOf(SNAPSHOT_FILES.elementOrbit)).toEqual(ELEMENT_SET_COLUMNS.filter(inOrbitFile));
    expect(headerOf(SNAPSHOT_FILES.elementOther)).toEqual(
      ELEMENT_SET_COLUMNS.filter((name) => !inOrbitFile(name)),
    );
    expect(new Set(ELEMENT_ORBIT_COLUMNS).size).toBe(ELEMENT_ORBIT_COLUMNS.length);
    expect(headerOf(SNAPSHOT_FILES.catalogue)).toEqual([...CATALOGUE_COLUMNS]);
    expect(headerOf(SNAPSHOT_FILES.drawn)).toEqual([...DRAWN_COLUMNS]);
    expect(headerOf(SNAPSHOT_FILES.history)).toEqual([...HISTORY_COLUMNS]);
  });

  it('describes the manifest: every field named in the type is there, with its kind', () => {
    const meta = json<SnapshotMeta>(SNAPSHOT_FILES.meta);
    expect(meta.schema_version).toBe(SNAPSHOT_SCHEMA_VERSION);
    for (const time of [
      meta.elements_retrieved_utc,
      meta.elements_first_retrieved_utc,
      meta.catalogue_retrieved_utc,
      meta.element_epochs.oldest,
      meta.element_epochs.median,
      meta.element_epochs.newest,
    ]) {
      expect(time).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}Z$/);
    }
    for (const day of Object.values(meta.catalogue_dates)) {
      expect(day).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    }
    expect(meta.elements_first_retrieved_utc <= meta.elements_retrieved_utc).toBe(true);
    expect(Number.isInteger(meta.element_epochs.after_retrieval)).toBe(true);
    for (const counts of [
      meta.counts.in_earth_orbit_by_class,
      meta.counts.drawn_by_class,
      meta.counts.not_drawn_by_class,
    ]) {
      expect(Object.keys(counts).sort()).toEqual([...OBJECT_CLASSES].sort());
    }
    expect(meta.inputs.length).toBeGreaterThan(0);
    for (const input of meta.inputs) {
      expect(input.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(input.bytes).toBeGreaterThan(0);
    }
  });

  it('has a manifest that lists every other file with its rows', () => {
    const meta = json<SnapshotMeta>(SNAPSHOT_FILES.meta);
    const others = Object.values(SNAPSHOT_FILES).filter((name) => name !== SNAPSHOT_FILES.meta);
    expect(Object.keys(meta.outputs).sort()).toEqual([...others].sort());
    for (const name of [
      SNAPSHOT_FILES.elements,
      SNAPSHOT_FILES.drawn,
      SNAPSHOT_FILES.catalogue,
      SNAPSHOT_FILES.history,
    ]) {
      expect(meta.outputs[name]?.rows, name).toBe(rowsOf(name));
    }
    expect(meta.counts.drawn).toBe(rowsOf(SNAPSHOT_FILES.elements));
    expect(meta.counts.drawn).toBe(rowsOf(SNAPSHOT_FILES.drawn));
    expect(meta.counts.catalogued).toBe(rowsOf(SNAPSHOT_FILES.catalogue));
  });

  it('describes the accounting and the answers', () => {
    const accounting = json<SnapshotAccounting>(SNAPSHOT_FILES.accounting);
    expect(accounting.schema_version).toBe(SNAPSHOT_SCHEMA_VERSION);
    expect(accounting.unaccounted).toBe(0);
    expect(accounting.catalogue.unaccounted).toBe(0);
    const removed = accounting.rules
      .filter((rule) => rule.effect === 'dropped' || rule.effect === 'merged')
      .reduce((sum, rule) => sum + rule.rows, 0);
    expect(accounting.rows_read).toBe(accounting.rows_kept + removed);
    for (const rule of accounting.rules) {
      expect(['dropped', 'merged', 'reclassified', 'noted']).toContain(rule.effect);
      expect(rule.sql_file).toBe(`pipeline/sql/rules/${rule.id}.sql`);
    }

    const answers = json<SnapshotAnswers>(SNAPSHOT_FILES.answers);
    expect(answers.schema_version).toBe(SNAPSHOT_SCHEMA_VERSION);
    expect(answers.answers.length).toBeGreaterThan(0);
    for (const answer of answers.answers) {
      expect(answer.sql_sha256).toMatch(/^[0-9a-f]{64}$/);
      for (const row of answer.rows) {
        expect(row).toHaveLength(answer.columns.length);
        for (const value of row) {
          expect(typeof value === 'string' || Number.isInteger(value)).toBe(true);
        }
      }
    }
  });
});
