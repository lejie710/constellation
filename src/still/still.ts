/**
 * The page without a moving picture: still pictures of the real globe, one
 * for each resting place of the page, in two shapes. They are photographs of
 * this page's own picture, made by `tools/capture-stills.mjs`, which also
 * writes when they were made and what they show (`stills/stills.json`).
 *
 * This module is asked for only where the picture cannot be drawn, and each
 * picture only when its place is reached, with the next place's fetched
 * ahead so that it is there before that place's words.
 *
 * Everything else on the page goes on unchanged: the numbers come from the
 * orbit worker, which needs no picture.
 */
import './still.css';

/** The places a still picture exists for, in the order the page reaches them. */
export const STILL_PLACES = ['now', 'whose', 'bare', 'today', 'junk', 'dash', 'ask'] as const;
export type StillPlace = (typeof STILL_PLACES)[number];

/** A window at most as wide as it is tall is shown the tall pictures. */
export const STILL_TALL_QUERY = '(max-aspect-ratio: 1/1)';
/** Where the pictures and their record are, beside the page. */
export const STILL_FOLDER = 'stills';
export const STILL_RECORD = 'stills.json';

/** The file of one place in one shape. */
export function stillFile(place: StillPlace, tall: boolean): string {
  return `${tall ? 'port' : 'desk'}-${place}.jpg`;
}

/** The record the tool writes beside the pictures. */
interface StillRecord {
  readonly made_ms?: unknown;
  readonly drawn?: unknown;
}

export interface Stills {
  /** Shows the picture of a place; the same place again costs nothing. */
  show(place: StillPlace): void;
  /** When the pictures were made and how many objects they show, or null when the record did not arrive. */
  readonly info: Promise<{ madeMs: number; drawn: number } | null>;
}

export function mountStills(stage: HTMLElement): Stills {
  const layer = document.createElement('div');
  layer.className = 'stage__still';
  stage.prepend(layer);
  const tall = window.matchMedia(STILL_TALL_QUERY);
  const pictures = new Map<string, HTMLImageElement>();
  let shown: HTMLImageElement | null = null;
  let place: StillPlace | null = null;

  const picture = (of: StillPlace): HTMLImageElement => {
    const file = stillFile(of, tall.matches);
    let made = pictures.get(file);
    if (made === undefined) {
      made = document.createElement('img');
      made.alt = '';
      made.decoding = 'async';
      made.draggable = false;
      made.src = `${STILL_FOLDER}/${file}`;
      layer.appendChild(made);
      pictures.set(file, made);
    }
    return made;
  };
  const show = (next: StillPlace): void => {
    const made = picture(next);
    place = next;
    if (made === shown) return;
    shown?.classList.remove('is-on');
    made.classList.add('is-on');
    shown = made;
    const following = STILL_PLACES[STILL_PLACES.indexOf(next) + 1];
    if (following !== undefined) picture(following);
  };
  // A window that changed shape is shown the other shape's picture of the same place.
  tall.addEventListener('change', () => {
    if (place !== null) show(place);
  });

  const info = fetch(`${STILL_FOLDER}/${STILL_RECORD}`)
    .then((response) => (response.ok ? (response.json() as Promise<StillRecord>) : null))
    .then((record) =>
      record !== null && typeof record.made_ms === 'number' && typeof record.drawn === 'number'
        ? { madeMs: record.made_ms, drawn: record.drawn }
        : null,
    )
    .catch(() => null);

  return { show, info };
}
