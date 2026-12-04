/**
 * The words and counts of the dashboard: every sentence, label and number it
 * shows is composed here, from the snapshot and the orbit worker's answers,
 * and tested without a page.
 *
 * The dashboard is the first screen's window again, with six notes round the
 * picture: the count, the sky looking up, rises and sets, the space station,
 * the nearest object, and what the objects overhead are. A visitor can pick
 * an object; its one pair of sentences is composed here too.
 */
import { compassPoint, type HorizonCrossing } from './observer-geometry.ts';
import { formatCount, formatCountdown, formatDurationMinutes } from './phrases.ts';
import { coordinateWords, placeWords, type Place } from './places.ts';
import { STORY_GROUP } from './story-words.ts';
import { MS_PER_HOUR } from './time.ts';
import { OBJECT_CLASSES, type EpochMs, type ObjectClass } from './types.ts';

// ---- where the sky is observed from, in words

/** The name of the page's own place, as its sentences say it. */
export const HOME_NAME = 'Penang';

/** Whose sky a sentence is about: the page's own place, or the visitor's. */
export type Where = 'home' | 'visitor';

/** "above Penang" or "above you". */
export const aboveWhom = (where: Where): string => (where === 'home' ? HOME_NAME : 'you');
/**
 * The place in the heading: "above Penang" or "above your location". The heading names the
 * place in full; the smaller lines, which follow it, say "you".
 */
export const headingWhere = (where: Where): string =>
  where === 'home' ? HOME_NAME : 'your location';
/** "from Penang" or "from you". */
const fromWhom = aboveWhom;
/** "Penang's sky" or "your sky". */
const whoseSky = (where: Where): string => (where === 'home' ? `${HOME_NAME}'s sky` : 'your sky');
/** The label pinned at the observer's mark. */
export const observerLabel = (where: Where): string => (where === 'home' ? HOME_NAME : 'You');

// ---- the location control

export const LOCATION_WORDS = {
  use: 'Use my location',
  asking: 'Asking the browser',
  back: `Back to ${HOME_NAME}`,
  /** The one line beside the control: where the location goes. */
  promise: 'Stays in your browser.',
  /** The visitor said no. */
  denied: `Location not shared. Still showing ${HOME_NAME}.`,
  /** The browser could not say, or has no way to ask. */
  failed: `Location not available. Still showing ${HOME_NAME}.`,
} as const;

/** The way home after a drag or a flight. */
export const backHomeWords = (where: Where): string =>
  where === 'home' ? `Back to ${HOME_NAME}` : 'Back to your location';

/** The quiet link of the direct address, back to the top of the story. */
export const SEE_THE_STORY = 'See the story';
/** The cue that the page goes on below the dashboard. */
export const MORE_BELOW = 'Below: ask the catalogue';
/** On a phone the first screen holds the picture and the ticker: its cue says the other notes follow. */
export const MORE_BELOW_NOTES = 'Below: more of what is overhead';
/** The sky dome's one caption. */
export const DOME_CAPTION = 'Looking up: north at the top, east on the left.';
/** The heading of the strip. */
export const OVERHEAD_HEADING = 'What is overhead';
/** The ticker before any crossing has been shown. */
export const TICKER_WAITING = 'Waiting for the next crossing.';

/**
 * A distance to a city in whole kilometres: "less than 1" below one, so the
 * page never says a visitor is 0 km from anywhere.
 */
export function cityDistanceWords(distanceKm: number): string {
  return distanceKm < 1 ? 'less than 1' : formatCount(Math.round(distanceKm));
}

/**
 * The one line a visitor's own location adds: their count, the nearest large
 * city, and the page's own place at the same second. Without a city (the
 * list did not arrive) the middle part is left out.
 */
export function bothCountsLine(
  visitorAbove: number,
  city: { readonly name: string; readonly distanceKm: number } | null,
  homeAbove: number,
): string {
  const near = city === null ? '' : `, ${cityDistanceWords(city.distanceKm)} km from ${city.name}`;
  return `${formatCount(visitorAbove)} above you${near}; ${formatCount(homeAbove)} above ${HOME_NAME}.`;
}

// ---- the nearest object

/** The index of the placed object nearest the observer, or -1 when none is placed. */
export function nearestIndex(rangeKm: Float32Array, placed: Uint8Array): number {
  let best = -1;
  let bestKm = Infinity;
  for (let i = 0; i < rangeKm.length; i++) {
    const km = rangeKm[i] ?? Infinity;
    if (placed[i] === 1 && km < bestKm) {
      bestKm = km;
      best = i;
    }
  }
  return best;
}

/** "The nearest is STARLINK-2103, 469 km away.", as the name and the distance, so each stays whole on its line. */
export function nearestParts(
  name: string,
  rangeKm: number,
): readonly [lead: string, name: string, joint: string, distance: string] {
  return ['The nearest is ', name, ', ', `${formatCount(Math.round(rangeKm))} km away.`];
}

// ---- the space station

/** The catalogue number of the space station of the fourth note. */
export const STATION_NORAD_ID = 25544;
/** The short line under the station's sentence, whenever it gives a time. */
export const STATION_CAVEAT = 'A pass time, not a promise of seeing it.';

/** What the page knows of the station's next pass. */
export type StationPass =
  | { readonly state: 'searching' }
  /** The element sets hold no usable row for it. */
  | { readonly state: 'unavailable' }
  /** No pass before the search ends. */
  | { readonly state: 'none'; readonly searchedUntilMs: EpochMs; readonly searchedFromMs: EpochMs }
  | { readonly state: 'pass'; readonly riseMs: EpochMs | null; readonly setMs: EpochMs | null };

/** The station's sentence and whether the short line goes with it. */
export interface StationWords {
  readonly line: string;
  readonly caveat: string;
  /** True when the pass this was written from is over and a new search is due. */
  readonly stale: boolean;
}

/**
 * The station's one sentence at `nowMs`. Before its rise it counts down to
 * the rise; while it is above, to the set; once the pass is over the words
 * say that the next is being found, and `stale` asks for a new search.
 */
export function stationWords(
  pass: StationPass,
  nowMs: EpochMs,
  minElevationDeg: number,
): StationWords {
  const rule = `${String(minElevationDeg)}°`;
  const finding = { line: 'Finding the next space station pass.', caveat: '' };
  switch (pass.state) {
    case 'searching':
      return { ...finding, stale: false };
    case 'unavailable':
      return { line: 'The space station is not in this data file.', caveat: '', stale: false };
    case 'none': {
      const hours = Math.round((pass.searchedUntilMs - pass.searchedFromMs) / MS_PER_HOUR);
      return {
        line: `No space station pass above ${rule} in the next ${formatCount(hours)} hours.`,
        caveat: '',
        stale: false,
      };
    }
    case 'pass': {
      if (pass.riseMs !== null && nowMs < pass.riseMs) {
        return {
          line: `The space station rises above ${rule} in ${formatCountdown(pass.riseMs - nowMs)}.`,
          caveat: STATION_CAVEAT,
          stale: false,
        };
      }
      if (pass.setMs === null) {
        return {
          line: `The space station is above ${rule} now.`,
          caveat: STATION_CAVEAT,
          stale: false,
        };
      }
      if (nowMs < pass.setMs) {
        return {
          line: `The space station is above ${rule} now, for another ${formatCountdown(pass.setMs - nowMs)}.`,
          caveat: STATION_CAVEAT,
          stale: false,
        };
      }
      return { ...finding, stale: true };
    }
  }
}

// ---- what is overhead

/** A kind of object as the strip names it, in the order it is shown. */
export const OVERHEAD_KINDS: readonly { readonly kind: ObjectClass; readonly words: string }[] = [
  { kind: 'payload_working', words: 'working satellites' },
  { kind: 'rocket_body', words: 'rocket bodies' },
  { kind: 'debris', words: 'debris' },
  { kind: 'payload_not_working', words: 'satellites recorded as not working' },
  { kind: 'payload_status_not_recorded', words: 'satellites with no status recorded' },
  { kind: 'unknown', words: 'objects of no identified type' },
];

/** One kind overhead, with its count. */
export interface OverheadKind {
  readonly kind: ObjectClass;
  readonly words: string;
  readonly count: number;
}

/** One piece of the strip: its length is its count. */
export interface StripPiece {
  /** `starlink` is the part of the working satellites the name rule gives to Starlink. */
  readonly key: ObjectClass | 'starlink';
  readonly count: number;
}

/** What the objects above the observer are. */
export interface Overhead {
  /** Every object above the observer. */
  readonly above: number;
  /** The kinds that are overhead now, in the order shown. A kind with none is left out. */
  readonly kinds: readonly OverheadKind[];
  /** Working satellites overhead that are Starlink. */
  readonly starlink: number;
  /** The strip's pieces, left to right. Their counts add up to `above`. */
  readonly strip: readonly StripPiece[];
}

/**
 * Counts the objects above the observer by what they are. `above`,
 * `classCodes` and `groups` have one entry per object in the worker's order;
 * a class code is the place of the class in `OBJECT_CLASSES`. Whatever is
 * overhead is named exactly: there is no "other".
 */
export function countOverhead(
  above: Uint8Array,
  classCodes: Uint8Array,
  groups: Uint8Array,
): Overhead {
  if (classCodes.length !== above.length || groups.length !== above.length) {
    throw new RangeError('Every array must have one entry per object');
  }
  const byCode = new Uint32Array(OBJECT_CLASSES.length);
  let starlink = 0;
  let total = 0;
  for (let i = 0; i < above.length; i++) {
    if (above[i] !== 1) continue;
    const code = classCodes[i] ?? -1;
    if (code < 0 || code >= OBJECT_CLASSES.length) {
      throw new RangeError(`Object ${String(i)} has no class the page knows`);
    }
    byCode[code] = (byCode[code] ?? 0) + 1;
    total++;
    if (groups[i] === STORY_GROUP.starlink) starlink++;
  }
  const kinds = OVERHEAD_KINDS.map(({ kind, words }) => ({
    kind,
    words,
    count: byCode[OBJECT_CLASSES.indexOf(kind)] ?? 0,
  })).filter((entry) => entry.count > 0);
  const strip: StripPiece[] = [];
  for (const entry of kinds) {
    if (entry.kind === 'payload_working' && starlink > 0) {
      strip.push({ key: 'starlink', count: starlink });
      if (entry.count > starlink) strip.push({ key: entry.kind, count: entry.count - starlink });
    } else {
      strip.push({ key: entry.kind, count: entry.count });
    }
  }
  return { above: total, kinds, starlink, strip };
}

/** A kind's label beside the strip: its words, its count, and for working satellites how many are Starlink. */
export function overheadLabel(
  entry: OverheadKind,
  starlink: number,
): { readonly words: string; readonly count: string; readonly of: string } {
  return {
    words: entry.words,
    count: formatCount(entry.count),
    of: entry.kind === 'payload_working' ? `${formatCount(starlink)} of them Starlink` : '',
  };
}

// ---- rises and sets

/** One line of the ticker: "rose NW" or "set SSW". */
export function crossingWords(type: HorizonCrossing, azimuthDeg: number): string {
  return `${type === 'rise' ? 'rose' : 'set'} ${compassPoint(azimuthDeg)}`;
}

// ---- the sky looking up

/**
 * Where an object stands on the sky dome, in the dome's own units from its
 * centre: the zenith at the centre, the horizon on the rim at `radius`,
 * elevation falling evenly between. Seen looking up, so north is at the top
 * and east is on the left; y grows downwards as on a screen.
 */
export function skyDomePoint(
  azimuthDeg: number,
  elevationDeg: number,
  radius: number,
): { readonly x: number; readonly y: number } {
  const r = radius * (1 - Math.max(0, Math.min(90, elevationDeg)) / 90);
  const azimuth = (azimuthDeg * Math.PI) / 180;
  return { x: -Math.sin(azimuth) * r, y: -Math.cos(azimuth) * r };
}

// ---- the four shortcuts

/** A named object the dashboard flies to. */
export interface Shortcut {
  readonly noradId: number;
  /**
   * The button's plain name, which also opens the object's sentence. `null`
   * takes the name the catalogue gives the object.
   */
  readonly plainName: string | null;
  /**
   * Whether the sentence says what kind of object it is. A space station is
   * not called a satellite: its name says what it is.
   */
  readonly saysKind: boolean;
}

/** The four, in the order of the row. Their catalogue numbers are checked against the snapshot by a test. */
export const SHORTCUTS: readonly Shortcut[] = [
  { noradId: STATION_NORAD_ID, plainName: 'The space station', saysKind: false },
  { noradId: 48274, plainName: 'China’s space station', saysKind: false },
  { noradId: 20580, plainName: 'Hubble', saysKind: true },
  { noradId: 52904, plainName: null, saysKind: true },
];
/** The word before the row of shortcuts. */
export const SHORTCUTS_LEAD = 'Go to';

/**
 * What a shortcut's control says when the pointer rests on it: the name the
 * catalogue gives its object, or, when the object has no position in the
 * orbit data in use, that it cannot be gone to.
 */
export function shortcutTitle(catalogueName: string, hasPosition: boolean): string {
  return hasPosition
    ? `${catalogueName} in the catalogue`
    : `${catalogueName} has no position in the orbit data in use`;
}

// ---- a picked object

/** What an object is, in plain words, by the class the catalogue gives it. */
export const KIND_WORDS: Readonly<Record<ObjectClass, string>> = {
  payload_working: 'a working satellite',
  payload_not_working: 'a satellite that no longer works',
  payload_status_not_recorded: 'a satellite with no status recorded',
  rocket_body: 'a rocket body',
  debris: 'a piece of debris',
  unknown: 'an object of no identified type',
};

/**
 * How a picked object is named, and whether its kind is said. An object whose
 * plain name says what it is (the two space stations) reads by that name and
 * without a kind however it was reached: by its shortcut, by a click or with
 * the keyboard. Any other object reads by its shortcut's plain name only when
 * the shortcut picked it, and otherwise by the catalogue's name.
 */
export function pickedIdentity(
  noradId: number,
  catalogueName: string,
  kind: ObjectClass | null,
  reachedBy: Shortcut | null,
): { readonly name: string; readonly kind: ObjectClass | null } {
  const unsaid = SHORTCUTS.find((shortcut) => shortcut.noradId === noradId && !shortcut.saysKind);
  if (unsaid !== undefined) return { name: unsaid.plainName ?? catalogueName, kind: null };
  return { name: reachedBy?.plainName ?? catalogueName, kind };
}

/** The facts of a picked object, each from the snapshot or the worker. */
export interface PickedFacts {
  /** The catalogue's name, or a plain name (`pickedIdentity`). */
  readonly name: string;
  /** `null` leaves the kind unsaid (an object whose plain name says what it is). */
  readonly kind: ObjectClass | null;
  /** 0 when the snapshot gives none. */
  readonly launchYear: number;
  /** Straight-line distance from the observer, in kilometres. */
  readonly rangeKm: number;
  /** Whether it is above the observer's horizon rule. */
  readonly above: boolean;
  readonly where: Where;
  /** The place under it; `null` where the grid names none. */
  readonly place: Place | null;
  /** The point on the ground under it. */
  readonly groundLatitudeDeg: number;
  readonly groundLongitudeDeg: number;
  /** True when its path over one revolution stays where it is now. */
  readonly stays: boolean;
}

/**
 * The picked object in words, as four parts so that the name and the
 * distance can be set apart: the name; what it is and when it was launched;
 * the distance; and a second sentence with the two facts that must not be
 * read as one. "In Penang's sky" is the horizon rule; "over Indonesia" is the
 * ground under the object. An object can be over another country and still
 * be in the observer's sky, so the two are said side by side, never as cause
 * and effect.
 */
/**
 * A sentence with its full stop. Some place names end in one of their own ("Hong Kong
 * S.A.R."), and a sentence that ends in such a name does not get a second.
 */
const closed = (sentence: string): string => (sentence.endsWith('.') ? sentence : `${sentence}.`);

export function pickedParts(
  facts: PickedFacts,
): readonly [name: string, what: string, distance: string, rest: string] {
  const year = facts.launchYear > 0 ? String(facts.launchYear) : null;
  let what: string;
  if (facts.kind === null) {
    what = year === null ? ' is ' : `, launched in ${year}, is `;
  } else {
    const kind = KIND_WORDS[facts.kind];
    const launched =
      year === null
        ? ''
        : facts.kind === 'debris'
          ? // The catalogue gives debris the date of the launch it came from.
            ` from a launch in ${year}`
          : facts.kind === 'payload_not_working' || facts.kind === 'payload_status_not_recorded'
            ? `, launched in ${year}`
            : ` launched in ${year}`;
    what = `, ${kind}${launched}, is `;
  }
  const over =
    facts.place === null
      ? coordinateWords(facts.groundLatitudeDeg, facts.groundLongitudeDeg)
      : placeWords(facts.place);
  const sky = whoseSky(facts.where);
  const second = facts.above
    ? `It is in ${sky} now, and over ${over}`
    : `It is not in ${sky} now, and is over ${over}`;
  return [
    facts.name,
    what,
    `${formatCount(Math.round(facts.rangeKm))} km`,
    ` from ${fromWhom(facts.where)}. ${closed(`${second}${facts.stays ? ', where it stays' : ''}`)}`,
  ];
}

/** The picked object's sentences as one text, for a screen reader. */
export const pickedSentence = (facts: PickedFacts): string => pickedParts(facts).join('');

/** The small line under a picked object: what its line on the picture is. */
export function pathLine(periodMinutes: number, stays: boolean): string {
  const time = formatDurationMinutes(periodMinutes);
  return stays
    ? `It goes once round in ${time}, in step with the turning Earth, so its path is a point.`
    : `The line is where it flies in the next ${time}, once round the Earth.`;
}

/** The control that lets a picked object go. */
export const CLEAR_WORD = 'Clear';

/** The one line shown while the picture has the keyboard's focus. */
export const keysHint = (where: Where): string =>
  `Left and right arrows step through the objects above ${aboveWhom(where)}.`;

/**
 * An object "stays" when its path over one revolution keeps within this many
 * degrees of where it is now, seen from the Earth's centre, and ends within
 * the second: a satellite that drifts a degree a day does not stay.
 */
export const STAYS_WITHIN_DEG = 1;
export const STAYS_ENDS_WITHIN_DEG = 0.2;

/**
 * Whether a path over one revolution stays over one place. `positionsEcefKm`
 * holds three numbers per position, the first being where the object is now.
 * A path with a position that could not be computed does not stay.
 */
export function pathStays(positionsEcefKm: Float32Array): boolean {
  const count = Math.floor(positionsEcefKm.length / 3);
  if (count < 2) return false;
  const x0 = positionsEcefKm[0] ?? NaN;
  const y0 = positionsEcefKm[1] ?? NaN;
  const z0 = positionsEcefKm[2] ?? NaN;
  const r0 = Math.hypot(x0, y0, z0);
  let widest = 0;
  let last = 0;
  for (let k = 1; k < count; k++) {
    const x = positionsEcefKm[k * 3] ?? NaN;
    const y = positionsEcefKm[k * 3 + 1] ?? NaN;
    const z = positionsEcefKm[k * 3 + 2] ?? NaN;
    const cos = (x * x0 + y * y0 + z * z0) / (Math.hypot(x, y, z) * r0);
    if (Number.isNaN(cos)) return false;
    last = (Math.acos(Math.max(-1, Math.min(1, cos))) * 180) / Math.PI;
    if (last > widest) widest = last;
  }
  return widest <= STAYS_WITHIN_DEG && last <= STAYS_ENDS_WITHIN_DEG;
}
