/**
 * The page's own furniture: the name top left and the marker of places on the
 * right edge.
 *
 * Each mark of the marker is a real link with its own address. Pressing one
 * goes there: a short way is scrolled, a long way is cut through a dark
 * moment. The address bar follows the reader with `history.replaceState`, so
 * nothing is added to the history, and an address with a place in it opens
 * there. On the direct address of the dashboard the story is not on the
 * page: its three places are ordinary links to the story.
 *
 * The marker is built from the list of places and shows a place only when
 * its section is on the page.
 */
import {
  FOOT_COVERS_AT,
  FOOT_UNDER_NAME_AT,
  isFarAway,
  PAGE_PLACES,
  PLACE_HELD_MS,
  placeAtScroll,
  placeIsHere,
  placeOfHash,
  PLACES_LABEL,
  placeTargetPx,
  VEIL_HOLD_MS,
  VEIL_OUT_MS,
  type PlaceKey,
  type PlaceLayout,
} from '../core/page-places.ts';

/** The stretches the story measures, as far as the places need them. */
export interface StoryStretches {
  readonly travelEndPx: number;
  readonly leaveStartPx: number;
  readonly dialStartPx: number;
  readonly homeStartPx: number;
  readonly homeEndPx: number;
}

export interface ChromeOptions {
  /** True on the direct address of the dashboard. */
  readonly direct: boolean;
  readonly reducedMotion: MediaQueryList;
  /** Takes a scroll position at once, picture and all. */
  readonly jump: (positionPx: number) => void;
}

/** What a test may read. */
export interface ChromeProbe {
  current: PlaceKey | null;
  /** Where each place on the page rests, in pixels of scroll. */
  targetsPx: Partial<Record<PlaceKey, number>>;
  /** True while the page holds the place its address named. */
  held: boolean;
}

export interface Chrome {
  /** Called when the layout was measured. */
  measure(stretches: StoryStretches): void;
  /** Called once a frame with the scroll position the picture shows. */
  frame(scrollPx: number): void;
  readonly probe: ChromeProbe;
}

/** The id of the element that marks, inside the section of the questions, where that section rests. */
const ASK_REST_MARK_ID = 'm-ask1';

export function mountChrome(options: ChromeOptions): Chrome {
  const { direct, reducedMotion, jump } = options;
  const root = document.documentElement;
  const header = document.getElementById('chrome');
  const name = document.getElementById('wordmark');
  const veil = document.getElementById('veil');
  const foot = document.getElementById('foot');
  if (!(header instanceof HTMLElement) || !(name instanceof HTMLAnchorElement)) {
    throw new Error('The page has no header for its name');
  }

  let layout: PlaceLayout = {
    direct,
    travelEndPx: 1,
    leaveStartPx: 1,
    dialStartPx: 2,
    homeStartPx: 3,
    homeEndPx: 4,
    askStartPx: null,
    askRestPx: null,
  };
  let footTopPx = Infinity;
  // The foot's links take focus only while the foot is on screen, like every control of the page:
  // Tab from another screen never moves the page under the reader.
  if (foot !== null) foot.inert = true;
  let footShown = false;
  const probe: ChromeProbe = { current: null, targetsPx: {}, held: false };

  // ---- the marker, from the list of places
  const nav = document.createElement('nav');
  nav.className = 'chrome__nav';
  nav.id = 'places';
  nav.setAttribute('aria-label', PLACES_LABEL);
  const list = document.createElement('ol');
  nav.appendChild(list);
  const links = new Map<PlaceKey, HTMLAnchorElement>();
  const items = new Map<PlaceKey, HTMLLIElement>();
  for (const place of PAGE_PLACES) {
    const item = document.createElement('li');
    const link = document.createElement('a');
    link.href = `#${place.key}`;
    link.dataset.place = place.key;
    const words = document.createElement('span');
    words.textContent = place.name;
    const mark = document.createElement('i');
    mark.setAttribute('aria-hidden', 'true');
    link.append(words, mark);
    item.appendChild(link);
    list.appendChild(item);
    links.set(place.key, link);
    items.set(place.key, item);
  }
  header.appendChild(nav);

  /** The story's own address, for the direct address's links to the places that are not on it. */
  const storyAddress = window.location.pathname;

  const target = (place: PlaceKey): number | null => placeTargetPx(place, layout);

  /** Which places are shown, and where each link leads. */
  const dress = (): void => {
    probe.targetsPx = {};
    for (const place of PAGE_PLACES) {
      const link = links.get(place.key);
      const item = items.get(place.key);
      if (link === undefined || item === undefined) continue;
      const here = placeIsHere(place.key, layout);
      const onPage = document.getElementById(place.key) !== null;
      // A place of the story is still offered from the direct address, as a link to the story.
      item.hidden = !onPage || (!here && !direct);
      link.href = here ? `#${place.key}` : `${storyAddress}#${place.key}`;
      const at = target(place.key);
      if (at !== null) probe.targetsPx[place.key] = at;
    }
    name.href = direct ? '#overhead' : '#now';
  };

  // ---- going to a place
  let cutTimer = 0;
  const go = (place: PlaceKey): void => {
    const to = target(place);
    if (to === null) return;
    window.clearTimeout(cutTimer);
    veil?.classList.remove('is-on');
    if (reducedMotion.matches) {
      jump(to);
      return;
    }
    if (!isFarAway(window.scrollY, to, window.innerHeight) || veil === null) {
      window.scrollTo({ top: to, behavior: 'smooth' });
      return;
    }
    veil.classList.add('is-on');
    cutTimer = window.setTimeout(() => {
      jump(target(place) ?? to);
      cutTimer = window.setTimeout(() => {
        veil.classList.remove('is-on');
      }, VEIL_HOLD_MS);
    }, VEIL_OUT_MS);
  };

  let held: PlaceKey | null = null;
  let heldUntilMs = 0;
  /** The place last written into the address; null while the address is bare. */
  let written: PlaceKey | null = null;

  const write = (place: PlaceKey): void => {
    if (window.location.hash === `#${place}`) return;
    window.history.replaceState(
      window.history.state,
      '',
      `${window.location.pathname}${window.location.search}#${place}`,
    );
  };

  const press =
    (place: PlaceKey) =>
    (event: MouseEvent): void => {
      // A press that opens a new tab, or a place that is on the story's own page, is the browser's.
      if (
        !placeIsHere(place, layout) ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        event.button !== 0
      ) {
        return;
      }
      event.preventDefault();
      held = null;
      write(place);
      written = place;
      go(place);
    };
  for (const place of PAGE_PLACES)
    links.get(place.key)?.addEventListener('click', press(place.key));
  name.addEventListener('click', press(direct ? 'overhead' : 'now'));

  // ---- an address with a place in it
  const asked = (): PlaceKey | null => placeOfHash(window.location.hash);
  const first = asked();
  if (first !== null) {
    if ('scrollRestoration' in window.history) window.history.scrollRestoration = 'manual';
    held = first;
    heldUntilMs = performance.now() + PLACE_HELD_MS;
    written = first;
  }
  const letGo = (): void => {
    held = null;
  };
  for (const type of ['wheel', 'touchstart', 'keydown', 'pointerdown'] as const) {
    window.addEventListener(type, letGo, { passive: true });
  }
  window.addEventListener('hashchange', () => {
    const place = asked();
    if (place !== null && place !== probe.current && placeIsHere(place, layout)) {
      written = place;
      go(place);
    }
  });

  let wasReading = false;
  let wasCovered = false;

  return {
    probe,
    measure(stretches) {
      const ask = document.getElementById('ask');
      const askRest = document.getElementById(ASK_REST_MARK_ID);
      layout = {
        direct,
        ...stretches,
        askStartPx: ask === null ? null : ask.offsetTop,
        askRestPx: ask === null ? null : ask.offsetTop + (askRest?.offsetTop ?? 0),
      };
      footTopPx = foot === null || foot.hidden ? Infinity : foot.offsetTop;
      dress();
    },
    frame(scrollPx) {
      if (held !== null) {
        const to = target(held);
        // The layout can still change after the first measure: stay on the place asked for.
        if (performance.now() > heldUntilMs || to === null) held = null;
        else if (Math.abs(to - window.scrollY) > 2) jump(to);
      }
      probe.held = held !== null;
      const shown = window.scrollY + window.innerHeight > footTopPx;
      if (shown !== footShown) {
        footShown = shown;
        if (foot !== null) foot.inert = !shown;
      }
      // The foot's reading text passes under the name's row: the row then stands on a ground of its own.
      const reading = scrollPx > footTopPx + FOOT_UNDER_NAME_AT * window.innerHeight;
      if (reading !== wasReading) {
        wasReading = reading;
        header.classList.toggle('is-reading', reading);
      }
      // The foot covers the picture: its fixed labels and the credit step out, so none shows through the text.
      const covered = scrollPx + FOOT_COVERS_AT * window.innerHeight > footTopPx;
      if (covered !== wasCovered) {
        wasCovered = covered;
        root.classList.toggle('is-foot', covered);
      }
      // While a place is held the page has just been put there: the picture's own position may be a frame behind.
      const place = placeAtScroll(held === null ? scrollPx : window.scrollY, layout);
      if (place === probe.current) return;
      const was = probe.current;
      probe.current = place;
      for (const [key, link] of links) {
        if (key === place) link.setAttribute('aria-current', 'location');
        else link.removeAttribute('aria-current');
      }
      // The address follows the reader; a page opened without a place in its address keeps it bare until the reader moves.
      if (held === null && (was !== null || written !== null) && place !== written) {
        write(place);
        written = place;
      }
    },
  };
}
