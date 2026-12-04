/**
 * The foot of the main page, after the three lines of "How we know it is
 * right": the one link to the method page, a short credit, and the line that
 * says what this device is showing.
 *
 * Everything else that explains a rule is on the method page
 * (`method-words.ts`).
 */
import { STEP_DOWN_FPS, type LevelReason, type PictureLevel } from './device-level.ts';
import { formatCount } from './phrases.ts';
import { MS_PER_SECOND } from './time.ts';

/** The method page's title, which is also the words of the link that leads to it. */
export const METHOD_HEADING = 'How these numbers are counted';

/** The method page's file, beside the main page's. */
export const METHOD_PAGE = 'method.html';

/** The address, on the method page, of its sources, terms and credits. */
export const CREDITS_ANCHOR = 'credits';

/** The words of the foot's link to the method page's credits. */
export const CREDITS_LINK_WORDS = 'Sources, terms and credits';

/**
 * The short credit: where the data is from and its date, and whose the
 * pictures of the Earth are. `dataDay` is the day the orbit data in use was
 * downloaded, as a written date.
 */
export function creditLine(dataDay: string): string {
  return `Orbit data and catalogue: CelesTrak${dataDay === '' ? '' : `, orbit data downloaded ${dataDay}`}. Earth images: NASA Earth Observatory.`;
}

/** "every second", "every 2 seconds". */
export function everyWords(intervalMs: number): string {
  const seconds = intervalMs / MS_PER_SECOND;
  return seconds === 1 ? 'every second' : `every ${formatCount(seconds)} seconds`;
}

/** What this device is shown, as the foot states it. */
export interface DeviceShown {
  readonly level: PictureLevel;
  readonly reason: LevelReason;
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

/**
 * The foot's last line: what this device is showing, and that all the
 * objects are counted. A lighter level states why it was chosen in one
 * clause; what is lighter in it is a paragraph of the method page
 * (`lighterParagraph` in `method-words.ts`), so the foot stays short on the
 * small screens that are shown the lighter picture.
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
  return (
    `This device is showing the ${device.level} picture, because ${levelReasonWords(device.reason)}. ` +
    `All ${count} objects with a position are still drawn and counted.`
  );
}
