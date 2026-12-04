/**
 * Shared vocabulary of the domain code. Types only: nothing here computes.
 *
 * Units are part of every name that carries a quantity (`Deg`, `Rad`, `Km`,
 * `Ms`, `S`), so a value is never passed without its unit being visible.
 */

/** An instant: milliseconds since 1970-01-01T00:00:00Z, as `Date.now()` gives. */
export type EpochMs = number;

/** A place on the Earth's surface from which the sky is observed (WGS 84). */
export interface Observer {
  /** Geodetic latitude in degrees, north positive, -90 to 90. */
  readonly latitudeDeg: number;
  /** Longitude in degrees, east positive, -180 to 180. */
  readonly longitudeDeg: number;
  /** Height above the ellipsoid in kilometres. */
  readonly heightKm: number;
}

/** A position or velocity as three numbers; the frame is named by the field that holds it. */
export interface Vector3 {
  readonly x: number;
  readonly y: number;
  readonly z: number;
}

/**
 * What an object in Earth orbit is, as the page speaks of it. The value is
 * decided once, by the pipeline, and travels in the `object_class` column of
 * `catalogue.csv`; the site never derives it again. The column is empty for
 * an object that is not in Earth orbit.
 */
export type ObjectClass =
  | 'payload_working'
  | 'payload_not_working'
  | 'payload_status_not_recorded'
  | 'rocket_body'
  | 'debris'
  | 'unknown';

/** Every value of {@link ObjectClass}, in the order the page lists them. */
export const OBJECT_CLASSES: readonly ObjectClass[] = [
  'payload_working',
  'payload_not_working',
  'payload_status_not_recorded',
  'rocket_body',
  'debris',
  'unknown',
];

/**
 * One orbit element set as published: the seventeen fields of a general
 * perturbations record in CSV form, each kept as the text that was read.
 * Turning the text into numbers is the propagator's job, in one place.
 */
export interface ElementSetRow {
  readonly OBJECT_NAME: string;
  readonly OBJECT_ID: string;
  readonly EPOCH: string;
  readonly MEAN_MOTION: string;
  readonly ECCENTRICITY: string;
  readonly INCLINATION: string;
  readonly RA_OF_ASC_NODE: string;
  readonly ARG_OF_PERICENTER: string;
  readonly MEAN_ANOMALY: string;
  readonly EPHEMERIS_TYPE: string;
  readonly CLASSIFICATION_TYPE: string;
  readonly NORAD_CAT_ID: string;
  readonly ELEMENT_SET_NO: string;
  readonly REV_AT_EPOCH: string;
  readonly BSTAR: string;
  readonly MEAN_MOTION_DOT: string;
  readonly MEAN_MOTION_DDOT: string;
}

/** The header of an element-set CSV file, in the published order. */
export const ELEMENT_SET_COLUMNS = [
  'OBJECT_NAME',
  'OBJECT_ID',
  'EPOCH',
  'MEAN_MOTION',
  'ECCENTRICITY',
  'INCLINATION',
  'RA_OF_ASC_NODE',
  'ARG_OF_PERICENTER',
  'MEAN_ANOMALY',
  'EPHEMERIS_TYPE',
  'CLASSIFICATION_TYPE',
  'NORAD_CAT_ID',
  'ELEMENT_SET_NO',
  'REV_AT_EPOCH',
  'BSTAR',
  'MEAN_MOTION_DOT',
  'MEAN_MOTION_DDOT',
] as const satisfies readonly (keyof ElementSetRow)[];
