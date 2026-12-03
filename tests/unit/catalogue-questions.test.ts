/**
 * The questions, run in Node through the same engine and the same loading
 * code the browser uses, over the shipped catalogue. Each answer must equal
 * the one the pipeline wrote with Python's SQLite from the same SQL text,
 * and each answer's sentence is composed from that row.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import initSqlJs from 'sql.js/dist/sql-wasm.js';
import { beforeAll, describe, expect, it } from 'vitest';
import { answerSentence, firstRow, QUESTION_IDS } from '../../src/core/answer-words.ts';
import { QUESTION_SQL } from '../../src/db/questions.ts';
import {
  buildCatalogue,
  isReadOnly,
  runQuery,
  setNotDrawn,
  type SqliteCatalogue,
} from '../../src/db/sqlite-catalogue.ts';

const SNAPSHOT = resolve(import.meta.dirname, '../../data/snapshot');
const sha256 = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');

interface PipelineAnswer {
  id: string;
  sql_sha256: string;
  columns: string[];
  rows: (string | number | null)[][];
  lights?: { sql_sha256: string; objects: number; with_elements: number; numbers_sha256: string };
}
const answers = new Map(
  (
    JSON.parse(readFileSync(resolve(SNAPSHOT, 'answers.json'), 'utf8')) as {
      answers: PipelineAnswer[];
    }
  ).answers.map((answer) => [answer.id, answer]),
);

/** How long the load may take before the tests give up on it, in milliseconds. */
const LOAD_TIMEOUT_MS = 120_000;

let catalogue: SqliteCatalogue;
beforeAll(async () => {
  const SQL = await initSqlJs();
  catalogue = buildCatalogue(SQL, readFileSync(resolve(SNAPSHOT, 'catalogue.csv'), 'utf8'));
  // Filling the table takes a second or two, and many times that on a machine busy with other work.
}, LOAD_TIMEOUT_MS);

describe('the catalogue in the browser’s engine', () => {
  it('holds every row of the shipped file, with drawn equal to has_elements', () => {
    const meta = JSON.parse(readFileSync(resolve(SNAPSHOT, 'meta.json'), 'utf8')) as {
      outputs: Record<string, { rows: number }>;
    };
    expect(catalogue.catalogueRows).toBe(meta.outputs['catalogue.csv']?.rows);
    expect(
      runQuery(catalogue.db, 'SELECT count(*) FROM catalogue WHERE drawn <> has_elements').rows,
    ).toEqual([[0]]);
    expect(
      runQuery(catalogue.db, 'SELECT count(*) FROM catalogue WHERE decay_date IS NULL').rows,
    ).toEqual([[0]]);
  });

  it.each(QUESTION_IDS)('answers %s exactly as the pipeline did, from the same text', (id) => {
    const expected = answers.get(id);
    if (expected?.lights === undefined) throw new Error(`answers.json has no entry for ${id}`);
    expect(sha256(QUESTION_SQL[id].sql)).toBe(expected.sql_sha256);
    expect(sha256(QUESTION_SQL[id].lights)).toBe(expected.lights.sql_sha256);
    const result = runQuery(catalogue.db, QUESTION_SQL[id].sql);
    expect(result.columns).toEqual(expected.columns);
    expect(result.rows).toEqual(expected.rows);
    const lights = runQuery(catalogue.db, QUESTION_SQL[id].lights).rows.map((row) => row[0]);
    expect(lights).toHaveLength(expected.lights.objects);
    expect(sha256(lights.map((number) => `${String(number)}\n`).join(''))).toBe(
      expected.lights.numbers_sha256,
    );
    // The sentence is composed from the pipeline's row without a fault.
    expect(answerSentence(id, firstRow(result.columns, result.rows))).toMatch(/\.$/);
  });

  it('counts only what is drawn once the picture says what it could not place', () => {
    const share = (): { starlink: number; working: number } => {
      const row = runQuery(catalogue.db, QUESTION_SQL.starlink_share.sql).rows[0] ?? [];
      return { starlink: Number(row[0]), working: Number(row[1]) };
    };
    const before = share();
    const lit = runQuery(catalogue.db, QUESTION_SQL.starlink_share.lights).rows;
    const one = Number(lit[0]?.[0]);
    const another = Number(lit[1]?.[0]);
    setNotDrawn(catalogue.db, [one, another]);
    expect(share()).toEqual({ starlink: before.starlink - 2, working: before.working - 2 });
    expect(runQuery(catalogue.db, QUESTION_SQL.starlink_share.lights).rows).toHaveLength(
      lit.length - 2,
    );
    // The next second both are placed again: the list replaces the last one.
    setNotDrawn(catalogue.db, []);
    expect(share()).toEqual(before);
  });

  it('runs a single statement that reads, and nothing else', () => {
    expect(isReadOnly('-- a comment\nSELECT 1')).toBe(true);
    expect(isReadOnly('WITH x AS (SELECT 1) SELECT * FROM x')).toBe(true);
    expect(isReadOnly('DELETE FROM catalogue')).toBe(false);
    expect(isReadOnly('SELECT 1; DELETE FROM catalogue')).toBe(false);
    expect(() => runQuery(catalogue.db, 'UPDATE catalogue SET drawn = 0')).toThrow();
    expect(
      runQuery(catalogue.db, 'SELECT count(*) FROM catalogue WHERE drawn <> has_elements').rows,
    ).toEqual([[0]]);
  });
});
