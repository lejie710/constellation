// The method page states two of the pipeline's rules in words: which status codes
// make a satellite a working one, and which name prefix counts an object for
// Starlink. The rules themselves are the pipeline's SQL. These tests read
// that SQL and hold the page's constants to it, so a change of a rule cannot
// leave the page stating the old one.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { NOT_WORKING_STATUS_CODE, WORKING_STATUS_CODES } from '../../src/core/method-words.ts';
import { STARLINK_NAME_PREFIX } from '../../src/core/story-words.ts';

const rule = (name: string): string =>
  readFileSync(resolve(import.meta.dirname, '../../pipeline/sql/rules', name), 'utf8');

/** The quoted texts of the one list `IN ( ... )` that follows `after` in the SQL. */
const quotedListAfter = (sql: string, after: string): string[] => {
  const from = sql.indexOf(after);
  if (from === -1) throw new Error(`The rule no longer holds "${after}"`);
  const list = /IN \(([^)]*)\)/.exec(sql.slice(from));
  if (list === null) throw new Error('The rule no longer holds a list of codes');
  return [...(list[1] ?? '').matchAll(/'([^']*)'/g)].map((match) => match[1] ?? '');
};

describe('the rules the method page states are the pipeline’s own', () => {
  it('names exactly the status codes the pipeline takes for a working satellite', () => {
    const sql = rule('object_class.sql');
    expect([...WORKING_STATUS_CODES]).toEqual(quotedListAfter(sql, 'upper(c.OPS_STATUS_CODE)'));
  });

  it('names the status code the pipeline takes for a satellite that no longer works', () => {
    const sql = rule('object_class.sql');
    const line = /c\.OPS_STATUS_CODE = '([^']+)' THEN 'payload_not_working'/.exec(sql);
    expect(line?.[1]).toBe(NOT_WORKING_STATUS_CODE);
  });

  it('names the prefix the pipeline counts for Starlink, at its full length', () => {
    const sql = rule('operator.sql');
    const line = /substr\(OBJECT_NAME, 1, (\d+)\) = '([^']+)' THEN 'Starlink'/.exec(sql);
    expect(line?.[2]).toBe(STARLINK_NAME_PREFIX);
    expect(Number(line?.[1])).toBe(STARLINK_NAME_PREFIX.length);
  });
});
