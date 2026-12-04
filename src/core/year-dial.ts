/**
 * The year dial of the third stop: how a share of scroll becomes a year, and
 * how the yearly counts become the hairline curve beside it. Pure functions,
 * so the dial is tested without a page.
 */

/** Year ticks on the curve, besides its first and last year. */
export const CURVE_TICK_YEARS: readonly number[] = [1980, 2000];

/** A tick this close to the last year, in years, is left out so two labels cannot touch. */
export const CURVE_TICK_GAP_YEARS = 8;

/** Above this share of the plot's height the marker's value is written under the marker. */
export const MARKER_HIGH_SHARE = 0.7;

/** The curve is drawn in a box this wide and this tall, in its own units. */
export const CURVE_BOX = { width: 1000, height: 100 } as const;

/** Where the dial stands. */
export interface DialReading {
  /** The year as a real number: what the picture is lit by. One past the last year at the end. */
  readonly yearExact: number;
  /** The year the dial shows: a whole year, never past the last. */
  readonly year: number;
}

/**
 * The dial at a share `progress` of its stretch of scroll, 0 to 1. Every year
 * from `firstYear` to `lastYear` gets the same length of scroll, the last one
 * included, so the dial reaches the last year before its stretch ends and
 * rests on it.
 */
export function dialReading(progress: number, firstYear: number, lastYear: number): DialReading {
  const years = lastYear - firstYear + 1;
  if (!Number.isSafeInteger(years) || years < 1) {
    throw new RangeError('The last year must not be before the first');
  }
  const share = progress < 0 ? 0 : progress > 1 ? 1 : progress;
  const yearExact = firstYear + share * years;
  return { yearExact, year: Math.min(lastYear, Math.floor(yearExact)) };
}

/** The share of the dial's stretch from which the last year is shown. */
export function lastYearFrom(firstYear: number, lastYear: number): number {
  const years = lastYear - firstYear + 1;
  return (years - 1) / years;
}

/**
 * The curve as the `d` of an SVG path inside {@link CURVE_BOX}: one corner
 * per year, the largest value at the top.
 */
export function curvePath(values: readonly number[]): string {
  if (values.length < 2) throw new RangeError('A curve needs at least two years');
  const top = Math.max(...values);
  if (!(top > 0)) throw new RangeError('A curve needs a value above zero');
  const last = values.length - 1;
  return values
    .map((value, k) => {
      const x = ((k / last) * CURVE_BOX.width).toFixed(1);
      const y = (CURVE_BOX.height - (value / top) * CURVE_BOX.height).toFixed(2);
      return `${k === 0 ? 'M' : 'L'}${x} ${y}`;
    })
    .join('');
}

/** One tick under the curve. */
export interface CurveTick {
  readonly year: number;
  /** Its place along the curve, 0 to 1. */
  readonly share: number;
  readonly edge: 'first' | 'last' | 'inner';
}

/** The ticks: the first year, the settled inner years that are clear of the last, and the last year. */
export function curveTicks(firstYear: number, lastYear: number): CurveTick[] {
  const span = lastYear - firstYear;
  if (!(span > 0)) throw new RangeError('The last year must be after the first');
  const inner = CURVE_TICK_YEARS.filter(
    (year) => year > firstYear && year <= lastYear - CURVE_TICK_GAP_YEARS,
  );
  return [
    { year: firstYear, share: 0, edge: 'first' },
    ...inner.map((year) => ({
      year,
      share: (year - firstYear) / span,
      edge: 'inner' as const,
    })),
    { year: lastYear, share: 1, edge: 'last' },
  ];
}

/** Where the travelling marker stands on the curve. */
export interface MarkerPlace {
  /** Along the curve, 0 to 1. */
  readonly xShare: number;
  /** Down from the top of the plot, 0 to 1. */
  readonly yShare: number;
  /** In the first half of the curve: its value is written to its right. */
  readonly early: boolean;
  /** Near the top of the plot: its value is written under it. */
  readonly high: boolean;
}

/**
 * The marker at `at` years after the first, which need not be whole: between
 * two years it stands on the line between their values.
 */
export function markerPlace(at: number, values: readonly number[]): MarkerPlace {
  const last = values.length - 1;
  if (last < 1) throw new RangeError('A curve needs at least two years');
  const clamped = at < 0 ? 0 : at > last ? last : at;
  const k0 = Math.min(last, Math.floor(clamped));
  const k1 = Math.min(last, k0 + 1);
  const value = (values[k0] ?? 0) + ((values[k1] ?? 0) - (values[k0] ?? 0)) * (clamped - k0);
  const top = Math.max(...values);
  return {
    xShare: clamped / last,
    yShare: 1 - value / top,
    early: clamped < 0.5 * last,
    high: value > MARKER_HIGH_SHARE * top,
  };
}
