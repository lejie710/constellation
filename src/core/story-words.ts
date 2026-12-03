/**
 * The words and counts of the second and third stops: whose the working
 * satellites are, how the sky filled up year by year, and how much of what
 * is tracked is junk.
 *
 * Every number on those screens, and every word that depends on a number, is
 * made here from two sources only: what the snapshot says each object is, and
 * the orbit worker's mark of which objects could be placed this second.
 * Nothing is typed in. The page calls these functions; so do the tests, with
 * their own count of the same files.
 */
import { formatCount, formatUtcDate, fractionPhrase } from './phrases.ts';
import type { SnapshotMeta } from './snapshot.ts';
import { OBJECT_CLASSES } from './types.ts';

/**
 * The operator name the pipeline writes for an object whose catalogue name
 * begins with the prefix below (`pipeline/sql/rules/operator.sql`).
 */
export const STARLINK_OPERATOR = 'Starlink';

/** The start of a catalogue name that the pipeline's operator rule looks for. */
export const STARLINK_NAME_PREFIX = 'STARLINK';

/** What a point's colour means at the second stop: one code per object. */
export const STORY_GROUP = {
  /** A working satellite the pipeline's name rule gives to Starlink. */
  starlink: 0,
  /** Any other working satellite. */
  otherWorking: 1,
  /** Everything else that is drawn. */
  rest: 2,
} as const;

const WORKING = OBJECT_CLASSES.indexOf('payload_working');
const JUNK_CODES: ReadonlySet<number> = new Set([
  OBJECT_CLASSES.indexOf('debris'),
  OBJECT_CLASSES.indexOf('rocket_body'),
  OBJECT_CLASSES.indexOf('payload_not_working'),
]);

/**
 * The group of an object from its class and the operator the pipeline named.
 * Only a working satellite can belong to a network: a Starlink satellite that
 * is recorded as not working is part of "everything else".
 */
export function storyGroup(classCode: number, operator: string): number {
  if (classCode !== WORKING) return STORY_GROUP.rest;
  return operator === STARLINK_OPERATOR ? STORY_GROUP.starlink : STORY_GROUP.otherWorking;
}

/**
 * Whether the catalogue records an object as one of the three kinds the page
 * calls junk: debris, a rocket body, or a payload recorded as not working. A
 * payload with no status recorded is not junk, and neither is an object of
 * unknown type.
 */
export function isJunk(classCode: number): boolean {
  return JUNK_CODES.has(classCode);
}

/** The counts of the objects drawn at one instant. */
export interface DrawnCounts {
  /** Objects the worker could place: the points on the picture. */
  readonly drawn: number;
  /** Working satellites among them. */
  readonly working: number;
  /** Starlink satellites among those. */
  readonly starlink: number;
  /** Objects of the three junk kinds among the drawn. */
  readonly junk: number;
  /** For each year from `firstYear`: drawn objects launched by the end of it. */
  readonly launchedBy: Uint32Array;
  /** For each year from `firstYear`: working satellites drawn that were launched in it. */
  readonly workingByYear: Uint32Array;
}

/**
 * One pass over the objects the worker placed. `placed`, `groups`, `junk` and
 * `launchYears` have one entry per object, in the worker's order. A launch
 * year outside `firstYear` to `lastYear` is counted at the nearer end.
 */
export function countDrawn(
  placed: Uint8Array,
  groups: Uint8Array,
  junk: Uint8Array,
  launchYears: Uint16Array,
  firstYear: number,
  lastYear: number,
): DrawnCounts {
  const years = lastYear - firstYear + 1;
  if (!Number.isSafeInteger(years) || years < 1) {
    throw new RangeError('The last year must not be before the first');
  }
  if (
    groups.length !== placed.length ||
    junk.length !== placed.length ||
    launchYears.length !== placed.length
  ) {
    throw new RangeError('Every array must have one entry per object');
  }
  const perYear = new Uint32Array(years);
  const workingByYear = new Uint32Array(years);
  let drawn = 0;
  let working = 0;
  let starlink = 0;
  let junkDrawn = 0;
  for (let i = 0; i < placed.length; i++) {
    if (placed[i] !== 1) continue;
    drawn++;
    const k = Math.min(years - 1, Math.max(0, (launchYears[i] ?? firstYear) - firstYear));
    perYear[k] = (perYear[k] ?? 0) + 1;
    if (junk[i] === 1) junkDrawn++;
    const group = groups[i];
    if (group === STORY_GROUP.rest) continue;
    working++;
    workingByYear[k] = (workingByYear[k] ?? 0) + 1;
    if (group === STORY_GROUP.starlink) starlink++;
  }
  const launchedBy = new Uint32Array(years);
  let run = 0;
  for (let k = 0; k < years; k++) {
    run += perYear[k] ?? 0;
    launchedBy[k] = run;
  }
  return { drawn, working, starlink, junk: junkDrawn, launchedBy, workingByYear };
}

/** The year of the third stop's sentence, and the count behind it. */
export interface SinceYear {
  readonly year: number;
  /** Working satellites drawn that were launched in `year` or later. */
  readonly since: number;
  readonly working: number;
}

/**
 * "Launched since": the latest year for which at least half of the working
 * satellites drawn were launched in that year or later. The same rule as the
 * question `working_launched_since.sql`. Null when no working satellite is
 * drawn: there is then no sentence to write.
 */
export function sinceYear(workingByYear: Uint32Array, firstYear: number): SinceYear | null {
  let working = 0;
  for (const count of workingByYear) working += count;
  if (working === 0) return null;
  let since = 0;
  for (let k = workingByYear.length - 1; k >= 0; k--) {
    since += workingByYear[k] ?? 0;
    if (since * 2 >= working) return { year: firstYear + k, since, working };
  }
  return null;
}

/** The opening words of the second stop's sentence: "Nearly two in three". */
export function whoseOpening(starlink: number, working: number): string {
  return fractionPhrase(starlink, working, 'counted');
}

/** The one small line of the second stop: how Starlink is counted. */
export function whoseSmallLine(): string {
  return `Counted by name: names beginning ${STARLINK_NAME_PREFIX}.`;
}

/** The opening words of the sentence at the dial's last year: "Nearly two in three". */
export function sinceOpening(rule: SinceYear): string {
  return fractionPhrase(rule.since, rule.working, 'counted');
}

/** The first part of the dial's count line, for a year by whose end `launched` of the `drawn` objects were up. */
export function yearCountLine(launched: number, drawn: number): string {
  if (launched === 0) return `None of the ${formatCount(drawn)} objects drawn`;
  if (launched === drawn) return `All ${formatCount(drawn)} objects drawn`;
  return `${formatCount(launched)} of the ${formatCount(drawn)} objects drawn`;
}

/**
 * The second part of the dial's count line. The catalogue's last year is not
 * a whole year, so the line names the catalogue's last day instead.
 */
export function yearByLine(year: number, lastYear: number, catalogueDay: string): string {
  return year === lastYear
    ? `had been launched by ${catalogueDay}, the date of the catalogue.`
    : `had been launched by the end of ${String(year)}.`;
}

/** A day written `YYYY-MM-DD`, as the page writes a date: "30 November 2026". */
export function dayText(isoDay: string): string {
  const timeMs = Date.parse(`${isoDay}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(isoDay) || Number.isNaN(timeMs)) {
    throw new RangeError(`A day must be written YYYY-MM-DD, got "${isoDay}"`);
  }
  return formatUtcDate(timeMs);
}

/** The heading of the hairline curve. */
export const CURVE_HEADING = 'Satellites and rocket bodies in Earth orbit at the end of each year';

/** The junk of the whole catalogue: the three kinds over everything in Earth orbit. */
export interface CatalogueJunk {
  readonly junk: number;
  readonly inEarthOrbit: number;
}

/** The junk sentence's two counts, from the manifest. */
export function catalogueJunk(counts: SnapshotMeta['counts']): CatalogueJunk {
  const byClass = counts.in_earth_orbit_by_class;
  return {
    junk: byClass.debris + byClass.rocket_body + byClass.payload_not_working,
    inEarthOrbit: counts.in_earth_orbit,
  };
}

/**
 * The opening words of the junk sentence, a share of a whole: "Nearly half
 * of", "46 percent of". They begin the sentence, so they begin with a capital
 * or a figure.
 */
export function junkOpening(catalogue: CatalogueJunk): string {
  return fractionPhrase(catalogue.junk, catalogue.inEarthOrbit, 'whole');
}

/** The one small line of the junk screen: the catalogue's own figure. */
export function junkSmallLine(catalogue: CatalogueJunk): string {
  return `${formatCount(catalogue.junk)} of the ${formatCount(catalogue.inEarthOrbit)} objects catalogued in Earth orbit.`;
}
