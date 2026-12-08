/**
 * The words of the method page: every rule a screen of the main page does
 * not explain, stated once, in short titled paragraphs; what was measured,
 * with what it was measured on; and where everything comes from.
 *
 * Each paragraph is composed here from the same constants the screens use
 * and from figures a script wrote from the repository's own files
 * (`src/generated/method.json`, `tools/write-proof.mjs`). Nothing in a
 * paragraph is typed in that can be computed.
 *
 * The method page is written when the site is built, so it cannot count what
 * is in the sky this second. Where the main page states a count of this
 * second, the method page states the count of the bundled data and names the
 * day of that data.
 */
import { ALTITUDE_BANDS } from './altitude-bands.ts';
import { CURTAIN_CAP_MS, CURTAIN_LIFT_MS } from './curtain-words.ts';
import {
  backHomeWords,
  HOME_NAME,
  LOCATION_WORDS,
  SHORTCUTS,
  SHORTCUTS_LEAD,
  STAYS_ENDS_WITHIN_DEG,
} from './dashboard-words.ts';
import {
  LEVELS,
  SKIP_ABOVE_FPS,
  STEP_DOWN_FPS,
  STEP_DOWN_WINDOWS,
  STEP_WINDOW_MS,
  TARGET_FPS,
  WEAK_MEMORY_GB,
  WEAK_THREADS,
} from './device-level.ts';
import { everyWords } from './foot-words.ts';
import { formatCount, formatUtcDate } from './phrases.ts';
import type { GridFigures } from './proof-words.ts';
import { LIVE_REFRESH_MIN_INTERVAL_MS, REFRESH_QUERIES } from './refresh.ts';
import type { SnapshotMeta } from './snapshot.ts';
import { STARLINK_NAME_PREFIX, catalogueJunk, type SinceYear } from './story-words.ts';
import { MS_PER_HOUR, MS_PER_SECOND, parseUtcTimestamp } from './time.ts';

/** The sections of the method page, in order. The key is the section's address on the page. */
export const METHOD_SECTIONS = [
  { key: 'right', title: 'How we know it is right' },
  { key: 'rules', title: 'The rules' },
  { key: 'measured', title: 'What was measured' },
  { key: 'evidence', title: 'Evidence' },
  { key: 'credits', title: 'Sources, terms and credits' },
] as const;

export type MethodSectionKey = (typeof METHOD_SECTIONS)[number]['key'];

/** The paragraphs of the rules, in the order they are read. */
export const RULE_ITEMS = [
  { key: 'drawn', title: 'What is drawn, and what is not' },
  { key: 'above', title: 'What “above” means' },
  { key: 'status', title: 'Working, not working, no status recorded' },
  { key: 'starlink', title: 'Starlink, counted by name' },
  { key: 'dial', title: 'The year dial' },
  { key: 'junk', title: 'What counts as junk' },
  { key: 'orbit', title: 'What counts as in Earth orbit' },
  { key: 'station', title: 'The space station' },
  { key: 'overhead', title: 'The overhead notes' },
  { key: 'pick', title: 'Picking an object, and its line' },
  { key: 'location', title: 'Your location' },
  { key: 'questions', title: 'The questions' },
  { key: 'refresh', title: 'Newer orbit data' },
  { key: 'lighter', title: 'The lighter picture' },
] as const;

export type RuleKey = (typeof RULE_ITEMS)[number]['key'];

/**
 * The status codes the catalogue's own documentation gives a working
 * satellite, and the one it gives a satellite that no longer works. The rule
 * itself is applied by the pipeline (`pipeline/sql/rules/`); these are the
 * words for it.
 */
export const WORKING_STATUS_CODES = ['+', 'P', 'B', 'S', 'X'] as const;
export const NOT_WORKING_STATUS_CODE = '-';

/**
 * The counts of the bundled data, as `src/generated/method.json` holds them:
 * every object of the orbit file counted by the functions the main page
 * counts with.
 */
export interface SnapshotCounts {
  /** When the last of the orbit files was downloaded, ISO 8601 in UTC. */
  readonly elementsRetrievedUtc: string;
  /** The catalogue's last day and its last launch, `YYYY-MM-DD`. */
  readonly catalogueThroughDay: string;
  readonly lastLaunchDay: string;
  readonly lastYear: number;
  /** Objects in the orbit file: the points the main page can draw. */
  readonly drawn: number;
  readonly working: number;
  readonly starlink: number;
  readonly junk: number;
  readonly since: SinceYear | null;
  /** Rows of the bundled list of cities and of the catalogue. */
  readonly cities: number;
  readonly catalogueRows: number;
}

/** The database behind the questions, as it was measured. */
export interface QuestionsDatabase {
  readonly engine: string;
  readonly version: string;
  readonly evidence: string;
}

/** What a measurement was taken on, and when. */
export interface MeasuredOn {
  readonly measuredUtc: string;
  readonly system: string;
  readonly browser: string;
  readonly graphics: string;
}

/** Pictures a second of the full picture in a desktop window. */
export interface DesktopFrames extends MeasuredOn {
  readonly headless: boolean;
  readonly objects: number;
  readonly runs: number;
  readonly casesPerRun: number;
  readonly picturesPerSecondAtLeast: number;
  readonly percentOfFramesAtLeast: number;
  readonly frameLimitMs: number;
  readonly passes: boolean;
  /** Cases that fell short, over all runs. */
  readonly misses: number;
  readonly lowestPicturesPerSecond: number;
  readonly lowestWithinSharePercent: number;
  readonly longestFrameMs: number;
  readonly evidence: string;
}

/** One factor by which the processor was slowed in the emulated phone. */
export interface PhoneRate {
  readonly rate: number;
  readonly startedAs: string;
  readonly endedAs: string;
  /** Figures measured at this factor, and how many of them are under the target. */
  readonly figures: number;
  readonly lowestPicturesPerSecond: number;
  readonly underTarget: number;
}

/** Pictures a second of the lighter picture in an emulated phone. */
export interface PhoneFrames extends MeasuredOn {
  readonly objects: number;
  readonly targetPicturesPerSecond: number;
  /** The factor of the declared case. */
  readonly declaredRate: number;
  readonly rates: readonly PhoneRate[];
  readonly evidence: string;
}

/**
 * One case of the first-paint measurement: a compression, throttled or not.
 * The sentence, the Earth and the points are each timed from the moment a
 * visitor can see them, which is never before the opening curtain is gone.
 */
export interface FirstPaintCase {
  readonly compression: string;
  readonly throttled: boolean;
  /** In how many of the case's loads the opening curtain was up. */
  readonly curtainShownRuns: number;
  readonly sentenceMs: number;
  readonly worstSentenceMs: number;
  readonly earthMs: number;
  readonly worstEarthMs: number;
  readonly pointsMs: number;
  readonly worstPointsMs: number;
  /** The slowest moment the page was live, whether or not the curtain was still up. */
  readonly worstPointsLiveMs: number;
  readonly bytesBeforePoints: number;
}

/** The measurement taken at the published address, as far as the method page states it. */
export interface PublishedPaint {
  readonly measuredUtc: string;
  /** In how many of its loads the opening curtain was up: none when it was taken before the curtain. */
  readonly curtainShownRuns: number;
  /** A case of it was outside a declared limit at its slowest load. */
  readonly miss: boolean;
  readonly evidence: string;
}

/** The first-paint measurement in one window. */
export interface FirstPaint extends MeasuredOn {
  readonly megabitsPerSecond: number;
  readonly delayMs: number;
  readonly runsPerCase: number;
  readonly objects: number;
  readonly limits: {
    readonly throttled: { readonly earthMs: number; readonly pointsMs: number };
    readonly unthrottled: { readonly pointsMs: number };
  };
  readonly cases: readonly FirstPaintCase[];
  readonly evidence: string;
}

/** A publisher of raw data, with its terms as `data/raw/sources.json` states them. */
export interface SourceRecord {
  readonly publisher: string;
  readonly terms: string;
  readonly files: number;
  readonly firstRetrievedUtc: string | null;
  readonly lastRetrievedUtc: string | null;
}

/** A library the site ships, as installed. */
export interface LibraryRecord {
  readonly name: string;
  readonly version: string;
  readonly licence: string;
}

/** `src/generated/method.json`. */
export interface MethodFigures {
  readonly command: string;
  readonly snapshot: SnapshotCounts;
  readonly database: QuestionsDatabase;
  readonly frameRate: { readonly desktop: DesktopFrames; readonly phone: PhoneFrames };
  readonly firstPaint: {
    readonly desktop: FirstPaint;
    readonly phone: FirstPaint;
    /** The measurement of the published site the tool wrote last. */
    readonly published: PublishedPaint;
    /** Measurements of the published site kept from before it, oldest first. */
    readonly publishedEarlier: readonly PublishedPaint[];
  };
  readonly sources: readonly SourceRecord[];
  readonly libraries: readonly LibraryRecord[];
  /** The path of every evidence file, sorted. */
  readonly evidence: readonly string[];
}

const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

/** An ISO 8601 instant as the day it falls on in UTC: "3 December 2026". */
export function utcDay(isoUtc: string): string {
  const timeMs = parseUtcTimestamp(isoUtc);
  if (timeMs === null) throw new RangeError(`Not an instant in UTC: "${isoUtc}"`);
  return formatUtcDate(timeMs);
}

/** A share as a percentage to one decimal place: "0.8". */
export function percentWords(part: number, whole: number): string {
  return whole > 0 ? ((part / whole) * 100).toFixed(1) : '0.0';
}

/** A grid's cell in words: "a tenth of a degree", "a quarter of a degree", or the figure. */
export function cellWords(cellDegrees: number): string {
  if (cellDegrees === 0.1) return 'a tenth of a degree';
  if (cellDegrees === 0.25) return 'a quarter of a degree';
  return `${String(cellDegrees)} degrees`;
}

/**
 * The note above the rules: whose figures these are. The main page counts
 * each second; this page was written with the site and states the bundled
 * data's counts.
 */
export function snapshotNote(dataDay: string, catalogueDay: string): string {
  return (
    `The counts on this page are those of the data the site ships with: orbit data downloaded ${dataDay}, catalogue of ${catalogueDay}. ` +
    'The main page counts again every second, and from newer orbit data once it has fetched some, so a figure there can differ from the one here.'
  );
}

/** What is drawn, and what is not: the orbit file's objects against the catalogue's. */
export function drawnParagraph(
  counts: SnapshotMeta['counts'],
  catalogueDay: string,
  dataDay: string,
): string {
  const missing = counts.not_drawn_by_class;
  const groups: readonly (readonly [number, string])[] = [
    [
      missing.payload_not_working + missing.payload_status_not_recorded,
      'satellites that no longer work or have no status recorded',
    ],
    [missing.debris, 'debris'],
    [missing.payload_working, 'working satellites'],
    [missing.rocket_body, 'rocket bodies'],
  ];
  const largest = [...groups].sort((a, b) => b[0] - a[0])[0] ?? groups[0];
  const notDrawn = counts.in_earth_orbit - counts.drawn;
  const named =
    counts.drawn_by_class.payload_working +
    counts.drawn_by_class.debris +
    counts.drawn_by_class.rocket_body;
  const kinds = 'working satellites, debris and rocket bodies';
  return (
    `The orbit data of ${dataDay} holds ${formatCount(counts.drawn)} objects, and they are what is drawn` +
    (named === counts.drawn
      ? `: ${kinds}. `
      : named >= 0.99 * counts.drawn
        ? `, almost all of them ${kinds}. `
        : '. ') +
    'Each point is where that object is this second, computed from its published orbit data, not received from the object. ' +
    `The public catalogue of ${catalogueDay} lists ${formatCount(counts.in_earth_orbit)} objects in Earth orbit. ` +
    `The other ${formatCount(notDrawn)} are counted in the numbers but not drawn: the source has no public orbit data for them, or no bulk query. ` +
    `${largest !== undefined && largest[0] * 2 > notDrawn ? 'Most' : 'The largest group'} of them are ${largest?.[1] ?? ''}. ` +
    'An object whose position cannot be computed for some second is left out of the picture and of the counts for that second, so the main page can state a few fewer.'
  );
}

/** What "above" means, with the ring's height and the two heights the page has words for. */
export function aboveParagraph(minElevationDeg: number, ringAltitudeKm: number): string {
  const low = ALTITUDE_BANDS.find((band) => band.key === 'low');
  const belt = ALTITUDE_BANDS.find((band) => band.key === 'belt');
  return (
    `An object is above a place when it is more than ${String(minElevationDeg)}° above that place’s horizon. ` +
    `The ring on the picture is where that line falls for an object ${formatCount(ringAltitudeKm)} km up. ` +
    'How many are above is counted on the main page every second, so this page states no such count.' +
    (low === undefined || belt === undefined
      ? ''
      : ` An object under ${formatCount(low.toKm)} km is low and crosses the sky in minutes; one ${formatCount(belt.fromKm)} to ${formatCount(belt.toKm)} km up is at the height of the geostationary belt.`)
  );
}

/** The three states of a satellite. */
export function statusParagraph(counts: SnapshotMeta['counts']): string {
  const codes = WORKING_STATUS_CODES;
  const notRecorded = counts.in_earth_orbit_by_class.payload_status_not_recorded;
  return (
    'The catalogue gives a satellite a status code. Here a satellite is working when the code is ' +
    `${codes.slice(0, -1).join(', ')} or ${codes[codes.length - 1] ?? ''}, and not working when it is “${NOT_WORKING_STATUS_CODE}”, the code documented as nonoperational. ` +
    `${formatCount(notRecorded)} ${plural(notRecorded, 'satellite', 'satellites')} in Earth orbit ${plural(notRecorded, 'has', 'have')} no status recorded at all. ` +
    'They are called neither, and they are not counted as junk.'
  );
}

/** Starlink is counted by the name the catalogue gives an object. */
export function starlinkParagraph(snapshot: SnapshotCounts, dataDay: string): string {
  return (
    `Counted by name: names beginning ${STARLINK_NAME_PREFIX}, among the ${formatCount(snapshot.working)} working satellites in the orbit data of ${dataDay}: ${formatCount(snapshot.starlink)}. ` +
    'The public catalogue has no operator field. Its owner field holds a country or organisation code, so the grouping by name is this site’s own rule.'
  );
}

/** The year dial: what a year switches on, where debris lights, and the sentence's own count. */
export function dialParagraph(
  snapshot: SnapshotCounts,
  catalogueDay: string,
  lastLaunchDay: string,
  dataDay: string,
): string {
  const { since } = snapshot;
  return (
    'Each point is where that object is this second; the years only switch on what is still up today. ' +
    'Debris lights at the year of the launch it came from, not of its break-up, so the line leaves it out. ' +
    `The line ends on ${catalogueDay}.` +
    (since === null
      ? ''
      : ` In the orbit data of ${dataDay}, ${formatCount(since.since)} of the ${formatCount(snapshot.working)} working satellites were launched from 1 January ${String(since.year)} to ${lastLaunchDay}, the last launch on file; ${String(snapshot.lastYear)} is not a full year.`)
  );
}

/** What counts as junk, in the catalogue and on the picture. */
export function junkParagraph(
  counts: SnapshotMeta['counts'],
  snapshot: SnapshotCounts,
  catalogueDay: string,
  dataDay: string,
): string {
  const byClass = counts.in_earth_orbit_by_class;
  const junk = catalogueJunk(counts);
  const others = [
    `${formatCount(byClass.payload_working)} working satellites`,
    `${formatCount(byClass.payload_status_not_recorded)} satellites with no status recorded`,
  ];
  if (byClass.unknown > 0) {
    others.push(
      `${formatCount(byClass.unknown)} ${plural(byClass.unknown, 'object', 'objects')} of no identified type`,
    );
  }
  return (
    `In the public catalogue of ${catalogueDay} that is ${formatCount(junk.junk)} of the ${formatCount(junk.inEarthOrbit)} objects in Earth orbit: ` +
    `${formatCount(byClass.debris)} debris, ${formatCount(byClass.rocket_body)} rocket bodies and ${formatCount(byClass.payload_not_working)} satellites recorded as not working. ` +
    `The orbit data of ${dataDay} holds ${formatCount(snapshot.junk)} of them, and the globe draws those in green; the rest lack public orbit data or a bulk query at the source. ` +
    `Not counted as junk, and not green: ${others.slice(0, -1).join(', ')} and ${others[others.length - 1] ?? ''}.`
  );
}

/** The Earth-orbit rule, in the catalogue's own three fields. */
export function orbitParagraph(): string {
  return (
    'An object is in Earth orbit here when the catalogue gives it no decay date, an orbit centre of the Earth and an orbit type of “orbit”. ' +
    'That leaves out what has come down, what has landed, and what circles the Sun, the Moon or another planet. ' +
    'Docked objects, station modules and visiting ships, have no orbit of their own and are not drawn.'
  );
}

/** The space station's pass: what the time is, and what it is not. */
export function stationParagraph(minElevationDeg: number, dataDay: string): string {
  return (
    `The space station is given as the next time it rises more than ${String(minElevationDeg)}° above the horizon. ` +
    'That is a pass time, not a promise of seeing it: whether the station is sunlit, and whether the sky is dark or clear, is not computed. ' +
    `The times come from its orbit data, downloaded on ${dataDay} in the data the site ships with, or from newer orbit data once the page has fetched some, and drift as that ages.`
  );
}

/** The notes round the dashboard's picture. */
export function overheadParagraph(minElevationDeg: number, tickerMinGapMs: number): string {
  return (
    `The small dome is the sky seen looking up, north at the top and east on the left; its fine ring is ${String(minElevationDeg)}° above the horizon. ` +
    `The list beside it shows objects crossing that line, at most one ${everyWords(tickerMinGapMs)}, picked at random from those that crossed. ` +
    'The nearest object is the one at the shortest straight-line distance this second. ' +
    'The strip sorts the objects overhead by what the catalogue says they are; Starlink is counted by name, as above.'
  );
}

/** Picking an object: the ring, the sentence, the line, the place named under it, and the shortcuts. */
export function pickParagraph(grid: GridFigures): string {
  const numberOfShortcuts = formatCount(SHORTCUTS.length);
  return (
    'Click a point and the page rings the drawn object nearest to it that is not hidden behind the Earth, taking one in front of the Earth before one seen beyond its edge. ' +
    'The sentence gives what the catalogue records for it: its name, its kind and the year of its launch (for debris, of the launch it came from). ' +
    `The distance is the straight line from ${HOME_NAME}, or from your location once the page has it, this second. ` +
    'The line is its path over the next revolution, computed by the same orbit model from its published orbit data and drawn as the turning Earth sees it, so it does not close on itself. ' +
    `An object that goes round once a day in step with the Earth, and ends the day within ${String(STAYS_ENDS_WITHIN_DEG)}° of where it began, stays over one place, and its line shrinks to a point. ` +
    `The country or sea named is the one under the object, from Natural Earth’s boundaries on a grid of ${cellWords(grid.cellDegrees)}, so close to a border or a coast it can name the neighbour. ` +
    `About ${percentWords(grid.surfaceWithoutNameShare, 1)} percent of the Earth’s surface has no name in the grid, mostly water along coasts; there, latitude and longitude are given. ` +
    `The ${numberOfShortcuts} names after “${SHORTCUTS_LEAD}” fly the view to that object and follow it. ` +
    `With a mouse the globe can be dragged, and “${backHomeWords('home')}” returns the view. ` +
    'Where a device is shown still pictures there is nothing to pick: the objects are counted, not drawn one by one.'
  );
}

/** The visitor's location: asked once, kept in the page. `cities` is the number of places in the bundled list. */
export function locationParagraph(cities: number): string {
  return (
    `“${LOCATION_WORDS.use}” asks the browser once. The coordinates stay in the page, in your browser: nothing is sent and nothing is stored. ` +
    `The nearest large city is the closest of the ${formatCount(cities)} places in a bundled list. ` +
    `Away from ${HOME_NAME}, the page still states ${HOME_NAME}’s count for the same second, and clock times are in your browser’s own time zone.`
  );
}

/** The questions: fixed SQL, a database in the browser, and the one count that is not a query. */
export function questionsParagraph(database: QuestionsDatabase, catalogueRows: number): string {
  const full = LEVELS.full.intervalMs;
  const lighter = LEVELS.lighter.intervalMs;
  return (
    `Each button runs one fixed SQL text in a database built in your browser from the public catalogue: ${formatCount(catalogueRows)} rows, ${database.engine} ${database.version}. ` +
    'Where a sentence of the story counts drawn objects, its query does too, so the numbers are equal. ' +
    'Debris is grouped by its name and the launch date the catalogue gives it. ' +
    `The count over ${HOME_NAME} is not a query: it comes from computing each orbit ${everyWords(full)}${lighter === full ? '' : `, or ${everyWords(lighter)} where a device is shown a lighter picture`}, not from the catalogue.`
  );
}

/** "one round of 3 requests in 6 hours": the refresh rule's two constants, in words. */
function roundWords(): string {
  const hours = LIVE_REFRESH_MIN_INTERVAL_MS / MS_PER_HOUR;
  const requests = REFRESH_QUERIES.length;
  return `one round of ${formatCount(requests)} ${plural(requests, 'request', 'requests')} in ${formatCount(hours)} ${plural(hours, 'hour', 'hours')}`;
}

/**
 * Newer orbit data: the rule by which the main page asks the publisher for
 * it, from the rule's own constants (`src/core/refresh.ts`).
 */
export function refreshParagraph(dataDay: string): string {
  return (
    `The site ships with the orbit data of ${dataDay}, and the first picture is always drawn from it. ` +
    `After that picture the main page may ask the publisher for newer orbit data: at most ${roundWords()} for a visitor. ` +
    'No request is sent a second time, and the first answer that is not a whole success ends the round. ' +
    'Newer data that arrives whole replaces the bundled orbit data, object by object, and is kept in your browser. ' +
    'A round that fails changes nothing: the page goes on with what an earlier round brought, or with the bundled data when there is none. ' +
    'The page states the date of the data it is showing.'
  );
}

const pixelWords = (ratio: number): string =>
  `${String(ratio)} ${ratio === 1 ? 'pixel' : 'pixels'} for each screen point`;

/**
 * The lighter picture: which device is shown it, that it holds every object,
 * and what is lighter in it, from the levels' own settings
 * (`src/core/device-level.ts`).
 */
export function lighterParagraph(): string {
  const { full, lighter, lightest } = LEVELS;
  const windowS = STEP_WINDOW_MS / MS_PER_SECOND;
  const trails = (pieces: number): string =>
    pieces > 0 ? `each trail is ${formatCount(pieces)} pieces` : 'there are no trails';
  const skipped =
    lightest.renderEvery > 1
      ? `, and while the page runs at ${formatCount(SKIP_ABOVE_FPS)} frames a second or more the picture is drawn on every ${lightest.renderEvery === 2 ? 'second' : `${formatCount(lightest.renderEvery)}th`} of them`
      : '';
  return (
    `A touch device, and a device that reports at most ${formatCount(WEAK_THREADS)} processor threads or ${formatCount(WEAK_MEMORY_GB)} GB of memory, is shown a lighter picture; the foot of the main page says which picture a device is shown, and why. ` +
    'Every object with a position is still drawn and counted in it, so every number means the same on every device. ' +
    `What is lighter: the picture is drawn at no more than ${pixelWords(lighter.pixelRatio)}, not ${String(full.pixelRatio)}; ${trails(lighter.trailSegments)}, not ${formatCount(full.trailSegments)}; ` +
    `and positions are recomputed ${everyWords(lighter.intervalMs)}, not ${everyWords(full.intervalMs)}, each point moving on at its own speed in between. ` +
    `The target is at least ${formatCount(TARGET_FPS)} pictures a second. ` +
    `The page measures the pictures it draws, and after ${formatCount(STEP_DOWN_WINDOWS)} stretches of ${formatCount(windowS)} seconds in a row under ${formatCount(STEP_DOWN_FPS)} a second it steps down once to a still lighter picture: ` +
    `${pixelWords(lightest.pixelRatio)}; ${trails(lightest.trailSegments)}${skipped}. ` +
    'A browser that cannot draw the moving picture is shown still pictures of it, with every number still computed.'
  );
}

/** Every paragraph of the rules, by its key. */
export interface RuleFacts {
  readonly counts: SnapshotMeta['counts'];
  readonly snapshot: SnapshotCounts;
  /** The catalogue's last day, the last launch on file and the day the orbit data was downloaded, as written dates. */
  readonly catalogueDay: string;
  readonly lastLaunchDay: string;
  readonly dataDay: string;
  readonly minElevationDeg: number;
  readonly ringAltitudeKm: number;
  readonly tickerMinGapMs: number;
  readonly grid: GridFigures;
  readonly database: QuestionsDatabase;
}

export function ruleParagraphs(facts: RuleFacts): Readonly<Record<RuleKey, string>> {
  const { counts, snapshot, catalogueDay, lastLaunchDay, dataDay } = facts;
  return {
    drawn: drawnParagraph(counts, catalogueDay, dataDay),
    above: aboveParagraph(facts.minElevationDeg, facts.ringAltitudeKm),
    status: statusParagraph(counts),
    starlink: starlinkParagraph(snapshot, dataDay),
    dial: dialParagraph(snapshot, catalogueDay, lastLaunchDay, dataDay),
    junk: junkParagraph(counts, snapshot, catalogueDay, dataDay),
    orbit: orbitParagraph(),
    station: stationParagraph(facts.minElevationDeg, dataDay),
    overhead: overheadParagraph(facts.minElevationDeg, facts.tickerMinGapMs),
    pick: pickParagraph(facts.grid),
    location: locationParagraph(snapshot.cities),
    questions: questionsParagraph(facts.database, snapshot.catalogueRows),
    refresh: refreshParagraph(dataDay),
    lighter: lighterParagraph(),
  };
}

// ---------------------------------------------------------------- what was measured

/** What a measurement was taken on, as one sentence. */
export function measuredOnWords(on: MeasuredOn): string {
  return `Measured on ${utcDay(on.measuredUtc)}: ${on.system}; ${on.browser}; graphics: ${on.graphics}.`;
}

/** A title, the sentences of a result, what it was taken on, and its evidence file. */
export interface MeasureWords {
  readonly key: string;
  readonly title: string;
  readonly text: string;
  /** Lines under the text, one for each case, where the result has cases. */
  readonly cases: readonly { readonly text: string; readonly miss: boolean }[];
  readonly on: string;
  /** What the measurement does not show. */
  readonly limits: string;
  readonly miss: boolean;
  readonly evidence: string;
}

/** The full picture in a desktop window: pictures a second. */
export function desktopFramesWords(frames: DesktopFrames): MeasureWords {
  const cases = frames.runs * frames.casesPerRun;
  const rule =
    `It passes when every case of every run draws at least ${formatCount(frames.picturesPerSecondAtLeast)} pictures a second ` +
    `with at least ${formatCount(frames.percentOfFramesAtLeast)} percent of its animation frames no longer than ${formatCount(frames.frameLimitMs)} ms; both figures were written down before measuring. `;
  const figures = `The lowest case drew ${String(frames.lowestPicturesPerSecond)} pictures a second, the lowest share of frames within the limit was ${String(frames.lowestWithinSharePercent)} percent, and the longest frame took ${String(frames.longestFrameMs)} ms.`;
  return {
    key: 'frames-desk',
    title: 'Pictures a second, the full picture',
    text:
      `The full picture of ${formatCount(frames.objects)} objects was measured in ${formatCount(frames.runs)} ${plural(frames.runs, 'visit', 'visits')} of ${formatCount(frames.casesPerRun)} cases each: every screen at rest, and the whole page scrolled down and back. ` +
      rule +
      (frames.passes
        ? `Met in all ${formatCount(cases)} cases. `
        : `A miss: ${formatCount(frames.misses)} of the ${formatCount(cases)} cases fell short. `) +
      figures,
    cases: [],
    on: measuredOnWords(frames),
    limits: frames.headless
      ? 'The browser ran without a window: its frames were paced by its own clock, not by a display. One machine, one browser.'
      : 'One machine, one browser.',
    miss: !frames.passes,
    evidence: frames.evidence,
  };
}

/** The lighter picture in an emulated phone: pictures a second, by how much the processor was slowed. */
export function phoneFramesWords(frames: PhoneFrames): MeasureWords {
  const target = frames.targetPicturesPerSecond;
  const cases = frames.rates.map((rate) => {
    const slowed =
      rate.rate === 1 ? 'Processor not slowed' : `Processor slowed ${formatCount(rate.rate)} times`;
    const which =
      rate.rate === frames.declaredRate
        ? ', the declared case'
        : rate.rate > frames.declaredRate
          ? ', a harsher case than the declared one'
          : '';
    const miss = rate.underTarget > 0;
    return {
      text:
        `${slowed}${which}: the lowest of ${formatCount(rate.figures)} figures is ${String(rate.lowestPicturesPerSecond)} pictures a second` +
        (miss
          ? `; ${formatCount(rate.underTarget)} ${plural(rate.underTarget, 'is', 'are')} under the target, ${plural(rate.underTarget, 'a miss', 'misses')}${rate.rate > frames.declaredRate ? ' in that harsher case' : ''}.`
          : ', within the target.') +
        (rate.endedAs === rate.startedAs
          ? ''
          : ` The page measured itself under its own limit and stepped down from the ${rate.startedAs} picture to the ${rate.endedAs} one.`),
      miss,
    };
  });
  const declaredMiss = frames.rates.some(
    (rate) => rate.rate === frames.declaredRate && rate.underTarget > 0,
  );
  return {
    key: 'frames-phone',
    title: 'Pictures a second, the lighter picture',
    text:
      `The lighter picture of ${formatCount(frames.objects)} objects was measured in a window the size of a phone’s, at rest and while the page was dragged by touch, with the processor slowed by a factor. ` +
      `The target, written down before measuring, is at least ${formatCount(target)} pictures a second in the declared case, the processor slowed ${formatCount(frames.declaredRate)} times.`,
    cases,
    on: measuredOnWords(frames),
    limits:
      'This is not a measurement on a phone: the window, the pixel ratio and the touch input are a phone’s; the processor, the graphics and the browser are the measuring machine’s.',
    miss: declaredMiss,
    evidence: frames.evidence,
  };
}

/** One case of a first-paint measurement, judged by its slowest run. */
export function firstPaintCaseWords(
  each: FirstPaintCase,
  limits: FirstPaint['limits'],
): { readonly text: string; readonly miss: boolean } {
  const ms = (value: number): string => `${formatCount(value)} ms`;
  if (!each.throttled) {
    const miss = each.worstPointsMs > limits.unthrottled.pointsMs;
    // The page can be live before a visitor sees it: the curtain may still be lifting.
    const under =
      each.curtainShownRuns > 0 && each.worstPointsLiveMs < each.worstPointsMs
        ? ` The page had drawn them after ${ms(each.worstPointsLiveMs)}, under the opening curtain.`
        : '';
    return {
      text: `Not throttled, ${each.compression}: points moving after ${ms(each.worstPointsMs)}, ${miss ? 'a miss' : 'within the limit'}.${under}`,
      miss,
    };
  }
  const judged = (worstMs: number, limitMs: number): string =>
    `${ms(worstMs)} (${worstMs > limitMs ? 'a miss' : 'within'})`;
  const late =
    each.worstEarthMs > limits.throttled.earthMs || each.worstPointsMs > limits.throttled.pointsMs;
  // The sentence and the Earth share one limit.
  const miss = late || each.worstSentenceMs > limits.throttled.earthMs;
  return {
    text:
      `Throttled, ${each.compression === 'none' ? 'no compression' : each.compression}: the sentence readable after ${judged(each.worstSentenceMs, limits.throttled.earthMs)}, ` +
      `the Earth fully shown after ${judged(each.worstEarthMs, limits.throttled.earthMs)}, points moving after ${judged(each.worstPointsMs, limits.throttled.pointsMs)}, ` +
      `${formatCount(each.bytesBeforePoints)} bytes sent before the points; ${miss ? 'a miss' : 'within the limits'}.`,
    miss,
  };
}

/**
 * What the opening curtain does to a first-paint measurement, where it was up
 * in a load: what it covers, how a time is counted under it, and that a
 * curtain that stands longer than a limit makes that limit a miss.
 */
export function curtainPaintWords(paint: FirstPaint): string {
  if (!paint.cases.some((each) => each.curtainShownRuns > 0)) return '';
  const ms = (value: number): string => `${formatCount(value)} ms`;
  const limitMs = paint.limits.throttled.earthMs;
  return (
    `A visit that begins at the first screen begins under the opening curtain: a dark ground with the name on it, which covers the sentence, the Earth and the points until the points are ready or ${ms(CURTAIN_CAP_MS)} after the visit began, whichever is first. ` +
    `It then takes about ${ms(CURTAIN_LIFT_MS)} to lift, and nothing below is counted as seen before it is gone: each time is the moment a visitor can see the thing. ` +
    (CURTAIN_CAP_MS > limitMs
      ? `The limits were written down before the curtain and are not moved: wherever the points take longer than ${ms(limitMs)}, the curtain is still up at that limit, so the sentence and the Earth are a miss, and are stated as one. `
      : '')
  );
}

/** Where the published site's own measurement is, and whether it is of the page with the curtain. */
export function publishedPaintWords(published: PublishedPaint): string {
  const result = published.miss ? 'missed a limit there' : 'was within its limits there';
  return published.curtainShownRuns > 0
    ? `The published site was measured on ${utcDay(published.measuredUtc)}, with the opening curtain, and ${result}: ${published.evidence}.`
    : `The published site was last measured on ${utcDay(published.measuredUtc)}, before it had the opening curtain, and ${result}: ${published.evidence}. With the curtain it has not been measured.`;
}

/** A measurement of the published site kept from before the last one, with its own verdict. */
export function earlierPublishedPaintWords(earlier: PublishedPaint): string {
  const result = earlier.miss ? 'missed a limit there' : 'was within its limits there';
  const curtain =
    earlier.curtainShownRuns > 0 ? 'with the opening curtain' : 'before it had the opening curtain';
  return `An earlier measurement of it, on ${utcDay(earlier.measuredUtc)}, ${curtain}, ${result}: ${earlier.evidence}.`;
}

/** Every measurement of the published site: the last, then each kept from before it. */
export function publishedPaintsWords(
  published: PublishedPaint,
  earlier: readonly PublishedPaint[],
): string {
  return [
    publishedPaintWords(published),
    ...[...earlier].reverse().map(earlierPublishedPaintWords),
    ...(earlier.length > 0
      ? [
          'Each was taken with the throttle laid over the measuring machine’s own connection to the host, which is not the same from one day to the next, so each is stated with its own result.',
        ]
      : []),
  ].join(' ');
}

/** First paint in one window: the limits, then each case. `where` names the window: "a desktop window". */
export function firstPaintWords(
  paint: FirstPaint,
  key: string,
  title: string,
  where: string,
  limits: string,
): MeasureWords {
  const cases = paint.cases.map((each) => firstPaintCaseWords(each, paint.limits));
  const ms = (value: number): string => `${formatCount(value)} ms`;
  return {
    key,
    title,
    text:
      `The built site was loaded with a cold cache in ${where}, ${formatCount(paint.runsPerCase)} times for each case, and each case is judged by its slowest load. ` +
      `The limits, written down before measuring: on a connection throttled to ${String(paint.megabitsPerSecond)} megabits a second with ${ms(paint.delayMs)} of delay, the sentence and the picture of the Earth within ${ms(paint.limits.throttled.earthMs)} and points moving within ${ms(paint.limits.throttled.pointsMs)}; not throttled, points moving within ${ms(paint.limits.unthrottled.pointsMs)}. ` +
      curtainPaintWords(paint) +
      'Times are from the start of the navigation.',
    cases,
    on: measuredOnWords(paint),
    limits,
    miss: cases.some((each) => each.miss),
    evidence: paint.evidence,
  };
}

/** Everything measured about speed, in the order it is read. */
export function measureWords(figures: MethodFigures): readonly MeasureWords[] {
  return [
    desktopFramesWords(figures.frameRate.desktop),
    phoneFramesWords(figures.frameRate.phone),
    firstPaintWords(
      figures.firstPaint.desktop,
      'paint-desk',
      'First paint, a desktop window',
      'a desktop window',
      `Not measured here: a real slow connection, a host’s own compression settings, and a second machine. ${publishedPaintsWords(figures.firstPaint.published, figures.firstPaint.publishedEarlier)}`,
    ),
    firstPaintWords(
      figures.firstPaint.phone,
      'paint-phone',
      'First paint, a window the size of a phone’s',
      'a window the size of a phone’s, with touch and the lighter picture',
      'This is not a measurement on a phone: the processor, the graphics and the browser are the measuring machine’s. Not measured: a real phone, a real slow connection, a host’s own compression settings, and a second machine. The published site has not been measured in a window of this size.',
    ),
  ];
}

// ---------------------------------------------------------------- sources, terms and credits

/** The typefaces the site ships, as the credits name them. */
export const TYPEFACES = ['Newsreader', 'Sofia Sans', 'Cascadia Mono'] as const;
export const TYPEFACE_LICENCE = 'SIL Open Font Licence 1.1';

/** The credits' first paragraph: who published what, with the two dates. */
export function sourcesParagraph(dataDay: string, catalogueDay: string): string {
  return (
    `Orbit data and catalogue: CelesTrak, from data published via Space-Track.org. Orbit data downloaded ${dataDay}; catalogue of ${catalogueDay}. ` +
    'Earth images: NASA Earth Observatory, Blue Marble and Black Marble; NASA does not endorse this site. ' +
    'City list, country and sea boundaries: Natural Earth. ' +
    'Orbit model: SGP4, as described by Vallado, Crawford, Hujsak and Kelso in “Revisiting Spacetrack Report #3”.'
  );
}

/** The record of downloads: every downloaded file with its address, time and checksum. */
export const DOWNLOADS_RECORD = 'data/raw/PROVENANCE.md';

/** One publisher's line: how many files, when, where they are listed, and its terms in the record's own words. */
export function sourceWords(source: SourceRecord): string {
  const first = source.firstRetrievedUtc === null ? null : utcDay(source.firstRetrievedUtc);
  const last = source.lastRetrievedUtc === null ? null : utcDay(source.lastRetrievedUtc);
  const when =
    first === null || last === null
      ? ''
      : first === last
        ? `, downloaded on ${first}`
        : `, downloaded from ${first} to ${last}`;
  return `${formatCount(source.files)} ${plural(source.files, 'file', 'files')}${when}, listed in ${DOWNLOADS_RECORD}. The terms, as that record states them: ${source.terms}`;
}

/** A library's line: "three 0.187.0, MIT licence". */
export function libraryWords(library: LibraryRecord): string {
  return `${library.name} ${library.version}, ${library.licence} licence`;
}

/** The typefaces' line. */
export function typefaceWords(): string {
  return `${TYPEFACES.slice(0, -1).join(', ')} and ${TYPEFACES[TYPEFACES.length - 1] ?? ''}, under the ${TYPEFACE_LICENCE}; the licence texts are shipped beside the files.`;
}

/** What the site asks of the network, and what it never does. */
export function privacyWords(): string {
  return (
    'No analytics, no cookies and no tracker. A location, if you give one, stays in your browser. ' +
    `Apart from its own files, the site asks one other address for one thing: the publisher of the orbit data, for newer orbit data, at most ${roundWords()} for a visitor. ` +
    'What a round brought is kept in your browser with its time, so that it is not asked for again, and stays in use until a later round brings newer. ' +
    'This page asks for nothing but its own text, style and typefaces.'
  );
}
