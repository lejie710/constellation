/**
 * "How these numbers are counted": the foot of the page, where every rule a
 * screen no longer explains is stated once, in short titled paragraphs.
 *
 * Each paragraph is composed here from the same constants and the same
 * figures the screens use, so that the foot cannot say a number the page does
 * not show. Nothing in a paragraph is typed in that can be computed.
 */
import { ALTITUDE_BANDS } from './altitude-bands.ts';
import {
  backHomeWords,
  HOME_NAME,
  LOCATION_WORDS,
  SHORTCUTS,
  SHORTCUTS_LEAD,
  STAYS_ENDS_WITHIN_DEG,
  type Where,
} from './dashboard-words.ts';
import {
  LEVELS,
  SKIP_ABOVE_FPS,
  STEP_DOWN_FPS,
  STEP_WINDOW_MS,
  TARGET_FPS,
  type LevelReason,
  type PictureLevel,
} from './device-level.ts';
import { formatCount } from './phrases.ts';
import type { GridFigures } from './proof-words.ts';
import type { SnapshotMeta } from './snapshot.ts';
import { STARLINK_NAME_PREFIX, catalogueJunk, type SinceYear } from './story-words.ts';
import { MS_PER_SECOND } from './time.ts';

export const FOOT_HEADING = 'How these numbers are counted';

/** The paragraphs, in the order they are read. */
export const FOOT_ITEMS = [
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
  { key: 'sources', title: 'Sources, dates and credits' },
] as const;

export type FootKey = (typeof FOOT_ITEMS)[number]['key'];

/**
 * The status codes the catalogue's own documentation gives a working
 * satellite, and the one it gives a satellite that no longer works. The rule
 * itself is applied by the pipeline (`pipeline/sql/rules/`); these are the
 * words for it.
 */
export const WORKING_STATUS_CODES = ['+', 'P', 'B', 'S', 'X'] as const;
export const NOT_WORKING_STATUS_CODE = '-';

/** The counts of the objects placed this second, as the screens state them. */
export interface DrawnNow {
  /** Objects with a position this second: the points on the picture. */
  readonly drawn: number;
  readonly working: number;
  readonly starlink: number;
  readonly junk: number;
}

const plural = (count: number, one: string, many: string): string => (count === 1 ? one : many);

/** "every second", "every 2 seconds". */
export function everyWords(intervalMs: number): string {
  const seconds = intervalMs / MS_PER_SECOND;
  return seconds === 1 ? 'every second' : `every ${formatCount(seconds)} seconds`;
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
 * What is drawn, and what is not. `inFile` is the number of objects in the
 * orbit file; the ones among them with no position this second are left out
 * of the picture and said so.
 */
export function drawnParagraph(
  counts: SnapshotMeta['counts'],
  now: DrawnNow,
  inFile: number,
  catalogueDay: string,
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
  const failed = inFile - now.drawn;
  const named =
    counts.drawn_by_class.payload_working +
    counts.drawn_by_class.debris +
    counts.drawn_by_class.rocket_body;
  const kinds = 'working satellites, debris and rocket bodies';
  return (
    (named === counts.drawn
      ? `${formatCount(now.drawn)} objects are drawn: ${kinds}. `
      : named >= 0.99 * counts.drawn
        ? `${formatCount(now.drawn)} objects are drawn, almost all of them ${kinds}. `
        : `${formatCount(now.drawn)} objects are drawn. `) +
    'Each point is where that object is this second, computed from its published orbit data, not received from the object. ' +
    `The public catalogue of ${catalogueDay} lists ${formatCount(counts.in_earth_orbit)} objects in Earth orbit. ` +
    `The other ${formatCount(notDrawn)} are counted in the numbers but not drawn: the source has no public orbit data for them, or no bulk query. ` +
    `${largest !== undefined && largest[0] * 2 > notDrawn ? 'Most' : 'The largest group'} of them are ${largest?.[1] ?? ''}.` +
    (failed > 0
      ? ` ${formatCount(failed)} of the ${formatCount(inFile)} objects in the orbit file ${plural(failed, 'has', 'have')} no computable position this second and ${plural(failed, 'is', 'are')} left out.`
      : '')
  );
}

/** The objects above the observer by height, for the second half of the paragraph on "above". */
export interface AboveNow {
  readonly count: number;
  readonly low: number;
  readonly belt: number;
  /** Between the two, or higher than the belt. */
  readonly other: number;
}

/** What "above" means, with the ring's height and, once counted, what is above now. */
export function aboveParagraph(
  minElevationDeg: number,
  ringAltitudeKm: number,
  where: Where,
  now: AboveNow | null,
): string {
  const belt = ALTITUDE_BANDS.find((band) => band.key === 'belt');
  const place = where === 'home' ? HOME_NAME : 'your location';
  return (
    `An object is above a place when it is more than ${String(minElevationDeg)}° above that place’s horizon. ` +
    `The ring on the picture is where that line falls for an object ${formatCount(ringAltitudeKm)} km up.` +
    (now === null || belt === undefined
      ? ''
      : ` Of the ${formatCount(now.count)} above ${place} now, ${formatCount(now.low)} ${plural(now.low, 'is', 'are')} low and crossing in minutes, ` +
        `${formatCount(now.belt)} ${plural(now.belt, 'is', 'are')} ${formatCount(belt.fromKm)} to ${formatCount(belt.toKm)} km up, the height of the geostationary belt, ` +
        `and ${formatCount(now.other)} ${plural(now.other, 'is', 'are')} between or higher.`)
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
export function starlinkParagraph(now: DrawnNow): string {
  return (
    `Counted by name: names beginning ${STARLINK_NAME_PREFIX}, among the ${formatCount(now.working)} working satellites drawn: ${formatCount(now.starlink)}. ` +
    'The public catalogue has no operator field. Its owner field holds a country or organisation code, so the grouping by name is this page’s own rule.'
  );
}

/** The year dial: what a year switches on, where debris lights, and the sentence's own count. */
export function dialParagraph(
  now: DrawnNow,
  since: SinceYear | null,
  lastYear: number,
  catalogueDay: string,
  lastLaunchDay: string,
): string {
  return (
    'Each point is where that object is this second; the years only switch on what is still up today. ' +
    'Debris lights at the year of the launch it came from, not of its break-up, so the line leaves it out. ' +
    `The line ends on ${catalogueDay}.` +
    (since === null
      ? ''
      : ` ${formatCount(since.since)} of the ${formatCount(now.working)} working satellites drawn were launched from 1 January ${String(since.year)} to ${lastLaunchDay}, the last launch on file; ${String(lastYear)} is not a full year.`)
  );
}

/** What counts as junk, in the catalogue and on the picture. */
export function junkParagraph(
  counts: SnapshotMeta['counts'],
  now: DrawnNow,
  catalogueDay: string,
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
    `The globe draws ${formatCount(now.junk)} of them, in green; the rest lack public orbit data or a bulk query at the source. ` +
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
    `The times come from its orbit data, downloaded on ${dataDay}, and drift as that ages.`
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
export function pickParagraph(where: Where, grid: GridFigures, hasPicture: boolean): string {
  if (!hasPicture) {
    return 'Without a picture there is nothing to pick: the objects are counted, not drawn one by one.';
  }
  const from = where === 'home' ? HOME_NAME : 'your location';
  const numberOfShortcuts = formatCount(SHORTCUTS.length);
  return (
    'Click a point and the page rings the drawn object nearest to it that is not hidden behind the Earth, taking one in front of the Earth before one seen beyond its edge. ' +
    'The sentence gives what the catalogue records for it: its name, its kind and the year of its launch (for debris, of the launch it came from). ' +
    `The distance is the straight line from ${from} this second. ` +
    'The line is its path over the next revolution, computed by the same orbit model from its published orbit data and drawn as the turning Earth sees it, so it does not close on itself. ' +
    `An object that goes round once a day in step with the Earth, and ends the day within ${String(STAYS_ENDS_WITHIN_DEG)}° of where it began, stays over one place, and its line shrinks to a point. ` +
    `The country or sea named is the one under the object, from Natural Earth’s boundaries on a grid of ${cellWords(grid.cellDegrees)}, so close to a border or a coast it can name the neighbour. ` +
    `About ${percentWords(grid.surfaceWithoutNameShare, 1)} percent of the Earth’s surface has no name in the grid, mostly water along coasts; there, latitude and longitude are given. ` +
    `The ${numberOfShortcuts} names after “${SHORTCUTS_LEAD}” fly the view to that object and follow it. ` +
    `With a mouse the globe can be dragged, and “${backHomeWords(where)}” returns the view.`
  );
}

/** The visitor's location: asked once, kept in the page. `cities` is the number of places in the bundled list. */
export function locationParagraph(cities: number): string {
  return (
    `“${LOCATION_WORDS.use}” asks the browser once. The coordinates stay in this page, in your browser: nothing is sent and nothing is stored. ` +
    `The nearest large city is the closest of the ${formatCount(cities)} places in a bundled list. ` +
    `Away from ${HOME_NAME}, the page still states ${HOME_NAME}’s count for the same second, and clock times are in your browser’s own time zone.`
  );
}

/** The database behind the questions, once it has been built in the browser. */
export interface QuestionsDatabase {
  readonly engine: string;
  readonly version: string;
  readonly catalogueRows: number;
}

/** The questions: fixed SQL, a database in the browser, and the one count that is not a query. */
export function questionsParagraph(database: QuestionsDatabase | null, intervalMs: number): string {
  return (
    'Each button runs one fixed SQL text in a database built in your browser from the public catalogue' +
    (database === null
      ? '. '
      : `: ${formatCount(database.catalogueRows)} rows, ${database.engine} ${database.version}. `) +
    'There is no text box and no language model. Where a sentence of the story counts drawn objects, its query does too, so the numbers are equal. ' +
    'Debris is grouped by its name and the launch date the catalogue gives it. ' +
    `The count over ${HOME_NAME} is not a query: it comes from computing each orbit ${everyWords(intervalMs)}, not from the catalogue.`
  );
}

/** Sources, dates and credits. `libraries` are the names of the libraries the page runs on. */
export function sourcesParagraph(
  dataDay: string,
  catalogueDay: string,
  libraries: readonly string[],
): string {
  return (
    `Orbit data and catalogue: CelesTrak, from data published via Space-Track.org. Orbit data downloaded ${dataDay}; catalogue of ${catalogueDay}. ` +
    'Earth images: NASA Earth Observatory, Blue Marble and Black Marble; NASA does not endorse this page. ' +
    'City list, country and sea boundaries: Natural Earth. ' +
    'Orbit model: SGP4, as described by Vallado, Crawford, Hujsak and Kelso in “Revisiting Spacetrack Report #3”. ' +
    `Libraries: ${libraries.join(', ')}. ` +
    'Typefaces: Newsreader, Sofia Sans and Cascadia Mono, under the SIL Open Font Licence. ' +
    'This page asks the internet for nothing while you read it: no analytics, no cookies.'
  );
}

/** What this device is shown, as the foot states it. */
export interface DeviceShown {
  readonly level: PictureLevel;
  readonly reason: LevelReason;
  /** Canvas pixels for each CSS pixel now, and the screen's own. */
  readonly pixelRatio: number;
  readonly screenPixelRatio: number;
  /** Pictures a second the page last measured itself drawing, or null before the first window. */
  readonly measuredRate: number | null;
  /** When the still pictures were made, in words, and how many objects they show; null when that is not known. */
  readonly still: { readonly made: string; readonly drawn: number } | null;
}

/** Why a level was chosen, as the words that follow "because". */
export function levelReasonWords(reason: LevelReason): string {
  switch (reason.kind) {
    case 'asked':
      return 'the address of this page asks for it';
    case 'no-webgl':
      return 'this browser cannot draw the moving picture';
    case 'touch':
      return 'this is a touch device';
    case 'threads':
      return `this device reports ${formatCount(reason.threads)} processor threads`;
    case 'memory':
      return `this device reports ${formatCount(reason.memoryGb)} GB of memory`;
    case 'measured':
      return `the lighter picture was measured at about ${formatCount(Math.round(reason.rate))} pictures a second here, under ${formatCount(STEP_DOWN_FPS)}`;
    case 'none':
      return 'nothing asks for less';
  }
}

const twoPlaces = (value: number): string => String(Math.round(value * 100) / 100);

/**
 * The line under the paragraphs: what this device is showing. Every level
 * states that all the objects are counted; a lighter level states what is
 * lighter, from the level's own settings.
 */
export function deviceLine(device: DeviceShown, drawn: number, intervalMs: number): string {
  const count = formatCount(drawn);
  if (device.level === 'still') {
    if (device.still === null) {
      return `This device cannot draw the picture, so the objects are not shown. All ${count} with a position are still counted, and every number is computed now, ${everyWords(intervalMs)}.`;
    }
    return (
      `This device is showing a still picture, because ${levelReasonWords(device.reason)}. ` +
      `The pictures were made ${device.still.made}, from the ${formatCount(device.still.drawn)} objects the moving page drew that second. ` +
      `All ${count} objects with a position now are counted, and every number is computed now, ${everyWords(intervalMs)}; nothing can be lit or moved in a still picture.`
    );
  }
  if (device.level === 'full') {
    return `This device is showing the full picture: all ${count} objects with a position are drawn, each recomputed ${everyWords(intervalMs)}.`;
  }
  const level = LEVELS[device.level];
  const pixels = `${twoPlaces(device.pixelRatio)} ${device.pixelRatio === 1 ? 'pixel' : 'pixels'} for each screen point`;
  const screen =
    device.screenPixelRatio > device.pixelRatio
      ? `, where this screen has ${twoPlaces(device.screenPixelRatio)}`
      : '';
  const trails =
    level.trailSegments > 0
      ? `each trail is ${formatCount(level.trailSegments)} pieces, not ${formatCount(LEVELS.full.trailSegments)}; `
      : 'there are no trails; ';
  const skipped =
    level.renderEvery > 1
      ? `while the page runs at ${formatCount(SKIP_ABOVE_FPS)} frames a second or more, the picture is drawn on every ${level.renderEvery === 2 ? 'second' : `${formatCount(level.renderEvery)}th`} of them; `
      : '';
  const measures =
    'The page measures itself' +
    (device.level === 'lighter'
      ? `, and steps down to a still lighter picture if it draws fewer than ${formatCount(STEP_DOWN_FPS)}`
      : '') +
    (device.measuredRate === null
      ? '.'
      : `; over the last ${formatCount(STEP_WINDOW_MS / MS_PER_SECOND)} seconds it drew ${formatCount(Math.round(device.measuredRate))} a second.`);
  return (
    `This device is showing the ${device.level} picture, because ${levelReasonWords(device.reason)}. ` +
    `All ${count} objects with a position are still drawn and counted, so every number means the same as on a desktop. ` +
    `What is lighter: the picture is drawn at ${pixels}${screen}; ${trails}${skipped}` +
    `positions are recomputed ${everyWords(intervalMs)}, not ${everyWords(LEVELS.full.intervalMs)}, and each point moves on its own speed in between. ` +
    `The target is at least ${formatCount(TARGET_FPS)} pictures a second. ${measures}`
  );
}

/** Everything the foot is composed from. */
export interface FootFacts {
  readonly counts: SnapshotMeta['counts'];
  /** Rows of the bundled list of cities. */
  readonly cities: number;
  /** The catalogue's last day, the last launch on file and the day the orbit data was downloaded, as written dates. */
  readonly catalogueDay: string;
  readonly lastLaunchDay: string;
  readonly dataDay: string;
  readonly now: DrawnNow;
  readonly inFile: number;
  readonly since: SinceYear | null;
  readonly lastYear: number;
  readonly minElevationDeg: number;
  readonly ringAltitudeKm: number;
  readonly intervalMs: number;
  readonly tickerMinGapMs: number;
  readonly where: Where;
  readonly above: AboveNow | null;
  readonly grid: GridFigures;
  readonly hasPicture: boolean;
  /** What this device is shown: the level of the picture and why. */
  readonly device: DeviceShown;
  readonly database: QuestionsDatabase | null;
  readonly libraries: readonly string[];
}

/** Every paragraph of the foot, by its key. */
export function footParagraphs(facts: FootFacts): Readonly<Record<FootKey, string>> {
  return {
    drawn: drawnParagraph(facts.counts, facts.now, facts.inFile, facts.catalogueDay),
    above: aboveParagraph(facts.minElevationDeg, facts.ringAltitudeKm, facts.where, facts.above),
    status: statusParagraph(facts.counts),
    starlink: starlinkParagraph(facts.now),
    dial: dialParagraph(
      facts.now,
      facts.since,
      facts.lastYear,
      facts.catalogueDay,
      facts.lastLaunchDay,
    ),
    junk: junkParagraph(facts.counts, facts.now, facts.catalogueDay),
    orbit: orbitParagraph(),
    station: stationParagraph(facts.minElevationDeg, facts.dataDay),
    overhead: overheadParagraph(facts.minElevationDeg, facts.tickerMinGapMs),
    pick: pickParagraph(facts.where, facts.grid, facts.hasPicture),
    location: locationParagraph(facts.cities),
    questions: questionsParagraph(facts.database, facts.intervalMs),
    sources: sourcesParagraph(facts.dataDay, facts.catalogueDay, facts.libraries),
  };
}
