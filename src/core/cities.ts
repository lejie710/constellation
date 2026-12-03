/**
 * The nearest large city to a place: what the page says to a visitor who
 * shared a location, so that they can see the page understood where they are.
 *
 * The list is `cities.csv` of the snapshot, written by the pipeline from the
 * populated places of Natural Earth. Nothing about the visitor leaves the
 * browser: the list is searched here.
 */
import { RAD_PER_DEG } from './geodesy.ts';
import { CITIES_COLUMNS } from './snapshot.ts';

/** One city of the list. */
export interface City {
  readonly name: string;
  readonly country: string;
  readonly latitudeDeg: number;
  readonly longitudeDeg: number;
  readonly population: number;
}

/**
 * The mean radius of the Earth in kilometres (IUGG): distances between two
 * places on the ground are measured along a sphere of this radius, which is
 * right to about half a percent and is stated to the kilometre.
 */
export const EARTH_MEAN_RADIUS_KM = 6371.0088;

const HEADER = CITIES_COLUMNS.join(',');

/** The fields of one CSV line: a field in quotes may hold commas, and a doubled quote is one quote. */
function fieldsOf(line: string): string[] {
  const fields: string[] = [];
  let field = '';
  let quoted = false;
  for (let at = 0; at < line.length; at++) {
    const character = line[at] ?? '';
    if (quoted) {
      if (character !== '"') field += character;
      else if (line[at + 1] === '"') {
        field += '"';
        at++;
      } else quoted = false;
    } else if (character === '"') quoted = true;
    else if (character === ',') {
      fields.push(field);
      field = '';
    } else field += character;
  }
  fields.push(field);
  return fields;
}

/** `cities.csv` text to a list. Throws on a header or a row that is not the contract's. */
export function parseCitiesCsv(text: string): City[] {
  const lines = text.split('\n');
  if (lines[lines.length - 1] === '') lines.pop();
  if (lines[0] !== HEADER) throw new Error(`cities.csv must begin with "${HEADER}"`);
  return lines.slice(1).map((line, row) => {
    const fields = fieldsOf(line);
    const latitudeDeg = Number(fields[2]);
    const longitudeDeg = Number(fields[3]);
    const population = Number(fields[4]);
    if (
      fields.length !== CITIES_COLUMNS.length ||
      (fields[0] ?? '') === '' ||
      !Number.isFinite(latitudeDeg) ||
      !Number.isFinite(longitudeDeg) ||
      !Number.isSafeInteger(population)
    ) {
      throw new Error(`cities.csv line ${String(row + 2)} is not a city`);
    }
    return {
      name: fields[0] ?? '',
      country: fields[1] ?? '',
      latitudeDeg,
      longitudeDeg,
      population,
    };
  });
}

/** The distance between two places along the ground, in kilometres, on a sphere of the mean radius. */
export function groundDistanceKm(
  latitudeADeg: number,
  longitudeADeg: number,
  latitudeBDeg: number,
  longitudeBDeg: number,
): number {
  const latA = latitudeADeg * RAD_PER_DEG;
  const latB = latitudeBDeg * RAD_PER_DEG;
  const halfLat = (latB - latA) / 2;
  const halfLon = ((longitudeBDeg - longitudeADeg) * RAD_PER_DEG) / 2;
  const h = Math.sin(halfLat) ** 2 + Math.cos(latA) * Math.cos(latB) * Math.sin(halfLon) ** 2;
  return 2 * EARTH_MEAN_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** A city and how far it is. */
export interface NearestCity {
  readonly city: City;
  readonly distanceKm: number;
}

/**
 * The city of the list nearest to a place, or `null` for an empty list. Of
 * two equally near, the one earlier in the list, which is the larger.
 */
export function nearestCity(
  cities: readonly City[],
  latitudeDeg: number,
  longitudeDeg: number,
): NearestCity | null {
  let best: NearestCity | null = null;
  for (const city of cities) {
    const distanceKm = groundDistanceKm(
      latitudeDeg,
      longitudeDeg,
      city.latitudeDeg,
      city.longitudeDeg,
    );
    if (best === null || distanceKm < best.distanceKm) best = { city, distanceKm };
  }
  return best;
}
