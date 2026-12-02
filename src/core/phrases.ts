/**
 * Wording rules: how values are turned into the text a visitor reads.
 *
 * Each rule is written once here and used everywhere a value is shown, so the
 * same number never appears in two spellings.
 */

/**
 * A count as the page prints it: a whole number with a comma between groups of
 * three digits, such as 29,401. The form is fixed and does not follow the
 * visitor's locale, so a figure on the page can be compared character for
 * character with the same figure in the pipeline's report.
 *
 * Throws on anything that is not a whole number of zero or more, because a
 * count that needs rounding or a sign is a fault to surface, not to format.
 */
export function formatCount(count: number): string {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError(`A count must be a whole number of zero or more, got ${String(count)}`);
  }
  return String(count).replace(/\B(?=(\d{3})+$)/g, ',');
}

/**
 * The simple fractions a share may be put into words as, smallest first.
 * `counted` is the wording for things that are counted ("two in three working
 * satellites"); `whole` is the wording for a part of a whole ("two thirds of
 * everything tracked").
 */
export const SIMPLE_FRACTIONS = [
  { numerator: 1, denominator: 4, counted: 'one in four', whole: 'a quarter of' },
  { numerator: 1, denominator: 3, counted: 'one in three', whole: 'a third of' },
  { numerator: 2, denominator: 5, counted: 'two in five', whole: 'two fifths of' },
  { numerator: 1, denominator: 2, counted: 'one in two', whole: 'half of' },
  { numerator: 3, denominator: 5, counted: 'three in five', whole: 'three fifths of' },
  { numerator: 2, denominator: 3, counted: 'two in three', whole: 'two thirds of' },
  { numerator: 3, denominator: 4, counted: 'three in four', whole: 'three quarters of' },
  { numerator: 4, denominator: 5, counted: 'four in five', whole: 'four fifths of' },
  { numerator: 9, denominator: 10, counted: 'nine in ten', whole: 'nine tenths of' },
] as const;

/**
 * How far a share may be from a simple fraction and still be named by it:
 * 3 percentage points, written as a fraction of whole numbers so the
 * comparison is exact. A share further than this from every simple fraction
 * is printed as a percentage.
 */
export const FRACTION_REACH = { numerator: 3, denominator: 100 } as const;

/**
 * How far a share may be from a simple fraction and still be called "About":
 * a quarter of a percentage point. Further below is "Nearly", further above
 * is "More than".
 */
export const FRACTION_ABOUT = { numerator: 1, denominator: 400 } as const;

/** Which of the two wordings of a fraction to use. */
export type FractionForm = 'counted' | 'whole';

/**
 * A share put into words, standing alone: "Nearly two in three", "About
 * half", "46 percent".
 *
 * The rule, stated once:
 * 1. The share is `part` out of `whole`, two whole numbers. Nothing is
 *    rounded before the comparison; every comparison is done in whole
 *    numbers, so a share exactly on an edge always falls the same way.
 * 2. The nearest of {@link SIMPLE_FRACTIONS} is found. On an exact tie the
 *    smaller fraction is taken.
 * 3. If the share is more than {@link FRACTION_REACH} from it, the share is
 *    printed as a whole percentage, halves rounded up: "46 percent". A share
 *    is never named by a fraction it is not close to.
 * 4. Otherwise the fraction is named, with "Nearly" when the share is below
 *    it by more than {@link FRACTION_ABOUT}, "More than" when above by more
 *    than that, and "About" in between. Exactly on either edge counts as
 *    inside: 3 points away is still named, a quarter point away is "About".
 *
 * Throws when `part` and `whole` are not whole numbers with
 * 0 <= part <= whole and whole > 0: a share of nothing has no wording.
 */
export function fractionAlone(part: number, whole: number, form: FractionForm = 'counted'): string {
  return fractionPhrase(part, whole, form).replace(/ of$/, '');
}

/**
 * The same share ready to be followed by what it is a share of: "Nearly two
 * in three" (then "working satellites"), "Nearly half of" (then "everything
 * tracked"), "46 percent of". The rule is the one stated on
 * {@link fractionAlone}.
 */
export function fractionPhrase(
  part: number,
  whole: number,
  form: FractionForm = 'counted',
): string {
  if (
    !Number.isSafeInteger(part) ||
    !Number.isSafeInteger(whole) ||
    whole <= 0 ||
    part < 0 ||
    part > whole
  ) {
    throw new RangeError(
      `A share needs whole numbers with 0 <= part <= whole and whole > 0, got ${String(part)} of ${String(whole)}`,
    );
  }
  // Distance from a fraction n/d, times whole * d, is |part * d - n * whole|.
  // Two distances are compared by cross-multiplying, so nothing is divided.
  let best: (typeof SIMPLE_FRACTIONS)[number] = SIMPLE_FRACTIONS[0];
  let bestGap = Math.abs(part * best.denominator - best.numerator * whole);
  for (const candidate of SIMPLE_FRACTIONS) {
    const gap = Math.abs(part * candidate.denominator - candidate.numerator * whole);
    if (gap * best.denominator < bestGap * candidate.denominator) {
      best = candidate;
      bestGap = gap;
    }
  }
  // signed = (share - fraction) * whole * denominator
  const signed = part * best.denominator - best.numerator * whole;
  const scale = whole * best.denominator;
  if (Math.abs(signed) * FRACTION_REACH.denominator > FRACTION_REACH.numerator * scale) {
    return `${String(Math.floor((200 * part + whole) / (2 * whole)))} percent of`;
  }
  const outsideAbout =
    Math.abs(signed) * FRACTION_ABOUT.denominator > FRACTION_ABOUT.numerator * scale;
  const qualifier = !outsideAbout ? 'About' : signed < 0 ? 'Nearly' : 'More than';
  return `${qualifier} ${form === 'whole' ? best.whole : best.counted}`;
}

const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

/**
 * An instant as the day it falls on in UTC, the way the page writes a date:
 * "30 November 2026". Fixed English wording, whatever the visitor's locale
 * or time zone.
 */
export function formatUtcDate(timeMs: number): string {
  if (!Number.isFinite(timeMs)) {
    throw new RangeError(`An instant must be a number, got ${String(timeMs)}`);
  }
  const date = new Date(timeMs);
  const month = MONTH_NAMES[date.getUTCMonth()] ?? '';
  return `${String(date.getUTCDate())} ${month} ${String(date.getUTCFullYear())}`;
}

/**
 * A length of time in words, to the nearest minute: "93 minutes" below two
 * hours, then "23 hours 56 minutes", and "2 hours" when no minutes are left
 * over. One minute is "1 minute".
 */
export function formatDurationMinutes(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes < 0) {
    throw new RangeError(`A length of time must be zero or more, got ${String(minutes)}`);
  }
  const whole = Math.round(minutes);
  const unit = (n: number) => (n === 1 ? 'minute' : 'minutes');
  if (whole < 120) return `${formatCount(whole)} ${unit(whole)}`;
  const hours = Math.floor(whole / 60);
  const rest = whole - hours * 60;
  return rest === 0
    ? `${formatCount(hours)} hours`
    : `${formatCount(hours)} hours ${String(rest)} ${unit(rest)}`;
}

/**
 * Time left on a countdown, to the nearest second: "39:39" (minutes and
 * seconds) below an hour, "2:05:09" from an hour up. A time already past
 * shows as "00:00".
 */
export function formatCountdown(remainingMs: number): string {
  if (Number.isNaN(remainingMs)) {
    throw new RangeError('A countdown needs a number');
  }
  const seconds = Math.max(0, Math.round(remainingMs / 1000));
  const two = (n: number) => String(n).padStart(2, '0');
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const rest = seconds % 60;
  return hours > 0
    ? `${String(hours)}:${two(minutes)}:${two(rest)}`
    : `${two(minutes)}:${two(rest)}`;
}

/**
 * A count rounded to the nearest thousand and printed like any other count:
 * 29,401 becomes "29,000". The page's public description says "About 29,000
 * objects"; the build writes the figure from the snapshot with this function,
 * so the description cannot fall behind the data.
 */
export function roundedThousands(count: number): string {
  if (!Number.isSafeInteger(count) || count < 0) {
    throw new RangeError(`A count must be a whole number of zero or more, got ${String(count)}`);
  }
  return formatCount(Math.round(count / 1000) * 1000);
}
