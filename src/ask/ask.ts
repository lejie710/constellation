/**
 * "Ask the catalogue": the story's sentences as buttons, then three further
 * questions. Pressing a button runs its SQL in the browser's database and
 * shows the answer as one serif sentence, composed from nothing but the row
 * the query returned. The objects the answer is about are lit on the pinned
 * globe, and a small line says how many of them the globe can draw.
 *
 * One answer at a time: pressing another replaces it; the same button again,
 * "Clear" or Escape removes it. Buttons only: no text box, no slider.
 *
 * This file and its style sheet are asked for after the first picture, and
 * the database is built only when the reader reaches the section.
 */
import './ask.css';
import {
  answerParts,
  ASK_CONTROLS,
  ASK_INVITATION,
  ASK_TITLE,
  ASK_WAITING,
  engineLine,
  firstRow,
  FURTHER_QUESTIONS,
  litLine,
  notAQueryLine,
  pickedClearWord,
  QUESTION_IDS,
  STORY_QUESTIONS,
  type AnswerPart,
  type AnswerRow,
  type QuestionId,
} from '../core/answer-words.ts';
import type { CatalogueDb, OpenCatalogueDb, SqlValue } from '../db/catalogue-db.ts';
import { QUESTION_SQL } from '../db/questions.ts';
import { ASK_ANSWER, ASK_COLOURS, type PointStyle } from '../scene/constants.ts';
import {
  litObjects,
  litSizePx,
  NO_EMPHASIS,
  notDrawnNow,
  stepEmphasis,
  type Emphasis,
} from './ask-plan.ts';

/** What the section needs of the page. */
export interface AskHost {
  /** The pinned block the section builds itself in. */
  readonly container: HTMLElement;
  /** The catalogue number of every object of the orbit data, in the picture's order. */
  readonly objectIds: Uint32Array;
  readonly openDb: OpenCatalogueDb;
  /** Which objects were placed at the worker's last answer; null before the first. */
  readonly placed: () => Uint8Array | null;
  /** A story sentence as its stop shows it now, or empty before it is written. */
  readonly storySentence: (id: QuestionId) => string;
  /** The place the sky is observed from, as the first sentence names it. */
  readonly where: () => string;
  /** How often the count over that place is computed, in milliseconds. */
  readonly intervalMs: number;
  /** Lights these objects in this style on the globe; null for none. False where there is no picture. */
  readonly emphasise: ((indices: readonly number[] | null, style: PointStyle) => void) | null;
  /** Told once, when the database has been built: what it is and how many rows it holds. */
  readonly opened?: (info: CatalogueDb['info']) => void;
  /**
   * Lets the section's globe be touched: given the elements the section built for it, once.
   * Null where there is no picture to pick from; nothing is then built for it.
   */
  readonly picture: ((parts: AskPictureParts) => AskPicture) | null;
  readonly reducedMotion: MediaQueryList;
  readonly problem: (what: string, error: unknown) => void;
}

/** The elements the section builds for its globe: the picked object's words, the keyboard's way in, the way back. */
export interface AskPictureParts {
  readonly container: HTMLElement;
  readonly keys: HTMLElement;
  readonly hint: HTMLElement;
  readonly box: HTMLElement;
  readonly line: HTMLElement;
  readonly path: HTMLElement;
  readonly clear: HTMLButtonElement;
  readonly back: HTMLButtonElement;
  readonly backWords: HTMLElement;
  /** An object was picked or let go. */
  readonly changed: () => void;
}

/** The section's globe, as the section drives it. */
export interface AskPicture {
  /** How strongly the section is shown, 0 to 1. */
  setShown(show: number): void;
  /** True while an object is picked. */
  readonly picked: boolean;
}

/** What is on screen, as plain data, for a test to read. */
export interface AskShown {
  readonly id: QuestionId;
  readonly sentence: string;
  readonly line: string;
  readonly columns: readonly string[];
  readonly rows: readonly (readonly SqlValue[])[];
  /** Every catalogue number the lights query returned. */
  readonly lights: readonly number[];
  /** Those of them lit on the globe. */
  readonly litNoradIds: readonly number[];
  readonly noPosition: number;
  /** The objects with an element set that had no position when the question ran. */
  readonly notDrawn: readonly number[];
  readonly elapsedMs: number;
}

export interface AskProbe {
  /** True once the database is built. */
  ready: boolean;
  engine: string;
  version: string;
  catalogueRows: number;
  buildMs: number;
  /** The question whose answer is open, or null. */
  open: QuestionId | null;
  shown: AskShown | null;
  /** How strongly the section is shown, 0 to 1. */
  show: number;
  /** True while an object picked on the section's globe is shown. */
  picked: boolean;
}

export interface Ask {
  readonly probe: AskProbe;
  /** The section is on its way into view: the database is built now. */
  reached(): void;
  /** How strongly the section is shown, 0 to 1. Away from it nothing can be pressed and an answer is let go. */
  setShown(show: number): void;
  /** The emphasis for this frame's picture. */
  emphasis(dtS: number): Emphasis;
  /** The story's sentences may have changed with the live numbers: the buttons follow. */
  labels(): void;
  press(id: QuestionId): Promise<void>;
  clear(): void;
}

const make = <K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text?: string,
): HTMLElementTagNameMap[K] => {
  const made = document.createElement(tag);
  if (className !== '') made.className = className;
  if (text !== undefined) made.textContent = text;
  return made;
};

export function mountAsk(host: AskHost): Ask {
  const { container, objectIds } = host;
  const indexByNumber = new Map<number, number>();
  for (let i = 0; i < objectIds.length; i++) indexByNumber.set(objectIds[i] ?? 0, i);
  const indexOf = (noradId: number): number => indexByNumber.get(noradId) ?? -1;

  // ---- the elements, in the order a reader meets them
  const column = make('div', 'ask__col');
  const top = make('div', 'ask__top');
  const title = make('h2', 'ask__title', ASK_TITLE);
  title.id = 'ask-title';
  const lead = make('p', 'ask__lead', ASK_INVITATION);
  const box = make('div', 'ask__answer');
  box.id = 'ask-answer';
  box.setAttribute('aria-live', 'polite');
  box.hidden = true;
  const elSentence = make('p', 'ask__sentence');
  elSentence.id = 'ask-sentence';
  const elLine = make('p', 'ask__drawn');
  elLine.id = 'ask-drawn';
  const controls = make('p', 'ask__ctl');
  const sqlButton = make('button', 'ask__link', ASK_CONTROLS.showSql);
  sqlButton.type = 'button';
  sqlButton.id = 'ask-sql-btn';
  sqlButton.setAttribute('aria-expanded', 'false');
  sqlButton.setAttribute('aria-controls', 'ask-sql');
  const clearButton = make('button', 'ask__link', ASK_CONTROLS.clear);
  clearButton.type = 'button';
  clearButton.id = 'ask-clear';
  controls.append(sqlButton, clearButton);
  const sqlBox = make('div', 'ask__sql');
  sqlBox.id = 'ask-sql';
  sqlBox.hidden = true;
  const sqlText = make('pre', '');
  sqlText.id = 'ask-sql-text';
  const engine = make('p', 'ask__meta');
  engine.id = 'ask-meta';
  sqlBox.append(sqlText, engine);
  box.append(elSentence, elLine, controls, sqlBox);
  top.append(title, lead, box);

  const bottom = make('div', 'ask__bottom');
  const storyList = make('ul', 'ask__list');
  storyList.id = 'ask-story';
  storyList.setAttribute('aria-label', 'The story’s sentences, as queries');
  const note = make('p', 'ask__note');
  note.id = 'ask-note';
  const moreList = make('ul', 'ask__list');
  moreList.id = 'ask-more';
  moreList.setAttribute('aria-label', 'Further questions');
  const buttons = new Map<QuestionId, HTMLButtonElement>();
  for (const id of QUESTION_IDS) {
    const button = make('button', 'ask__q', FURTHER_QUESTIONS[id] ?? '');
    button.type = 'button';
    button.dataset.q = id;
    button.setAttribute('aria-pressed', 'false');
    const item = make('li', '');
    item.append(button);
    (STORY_QUESTIONS.includes(id) ? storyList : moreList).append(item);
    buttons.set(id, button);
  }
  bottom.append(storyList, note, moreList);
  column.append(top, bottom);
  container.append(column);

  // The object a visitor picked on the globe: its sentence takes the questions' place, so a
  // question cannot be pressed until it is let go. Built only where there is a picture.
  let picture: AskPicture | null = null;
  let pickClear: HTMLButtonElement | null = null;
  if (host.picture !== null) {
    const pickBox = make('div', 'ask__pick');
    pickBox.id = 'ask-pick';
    pickBox.setAttribute('role', 'group');
    pickBox.setAttribute('aria-label', 'The object you picked');
    pickBox.hidden = true;
    const pickLine = make('p', 'ask__pickline');
    pickLine.id = 'ask-pick-line';
    const pickRow = make('p', 'ask__pickpath');
    const pickPath = make('span', '');
    pickPath.id = 'ask-pick-path';
    pickClear = make('button', 'ask__link', pickedClearWord(false));
    pickClear.type = 'button';
    pickClear.id = 'ask-pick-clear';
    pickRow.append(pickPath, ' ', pickClear);
    pickBox.append(pickLine, pickRow);
    bottom.prepend(pickBox);
    // The keyboard's way into the picture: the arrows step through the objects above the observer.
    const keys = make('div', 'ask__keys');
    keys.id = 'ask-keys';
    keys.tabIndex = 0;
    keys.setAttribute('role', 'group');
    keys.setAttribute('aria-label', 'The picture');
    const hint = make('span', '');
    keys.append(hint);
    // The way back after a drag, top right; by the keyboard it comes straight after the picture.
    const back = make('button', 'ask__back');
    back.type = 'button';
    back.id = 'ask-back';
    back.hidden = true;
    const backMark = make('i', '');
    backMark.setAttribute('aria-hidden', 'true');
    const backWords = make('span', '');
    back.append(backMark, backWords);
    container.append(keys, back);
    picture = host.picture({
      container,
      keys,
      hint,
      box: pickBox,
      line: pickLine,
      path: pickPath,
      clear: pickClear,
      back,
      backWords,
      changed: () => {
        probe.picked = picture?.picked ?? false;
      },
    });
  }
  container.inert = true;
  container.hidden = false;

  const probe: AskProbe = {
    ready: false,
    engine: '',
    version: '',
    catalogueRows: 0,
    buildMs: 0,
    open: null,
    shown: null,
    show: 0,
    picked: false,
  };

  let openId: QuestionId | null = null;
  let sqlOpen = false;
  /** Counts presses and clears: an answer that arrives for an older one is dropped. */
  let token = 0;
  let dimGoal = 1;
  let emphasis: Emphasis = NO_EMPHASIS;
  let db: Promise<CatalogueDb> | null = null;
  let on = false;

  const labels = (): void => {
    const line = notAQueryLine(host.where(), host.intervalMs);
    if (note.textContent !== line) note.textContent = line;
    for (const id of STORY_QUESTIONS) {
      const button = buttons.get(id);
      const text = host.storySentence(id);
      if (button !== undefined && text !== '' && button.textContent !== text) {
        button.textContent = text;
      }
    }
  };
  labels();

  const render = (): void => {
    for (const [id, button] of buttons) {
      button.setAttribute('aria-pressed', id === openId ? 'true' : 'false');
    }
    container.classList.toggle('has-answer', openId !== null);
    // While the SQL is read the other questions step out, so the block is never taller than the window.
    container.classList.toggle('is-sql', sqlOpen && openId !== null);
    box.hidden = openId === null;
    sqlBox.hidden = !sqlOpen || openId === null;
    sqlButton.setAttribute('aria-expanded', sqlOpen ? 'true' : 'false');
    sqlButton.textContent = sqlOpen ? ASK_CONTROLS.hideSql : ASK_CONTROLS.showSql;
    // Beside an open answer, which has a "Clear" of its own, the picked object's control says whose it is.
    if (pickClear !== null) pickClear.textContent = pickedClearWord(openId !== null);
    probe.open = openId;
  };

  const light = (indices: readonly number[] | null, colour: string): void => {
    host.emphasise?.(indices, {
      colour,
      opacity: ASK_ANSWER.opacity,
      sizePx: litSizePx(indices?.length ?? 0),
    });
  };

  const database = (): Promise<CatalogueDb> => {
    db ??= host.openDb().then((opened) => {
      probe.ready = true;
      probe.engine = opened.info.engine;
      probe.version = opened.info.version;
      probe.catalogueRows = opened.info.catalogueRows;
      probe.buildMs = opened.info.buildMs;
      host.opened?.(opened.info);
      return opened;
    });
    return db;
  };

  const write = (parts: readonly AnswerPart[], colour: string): void => {
    elSentence.textContent = '';
    for (const part of parts) {
      if (part.text === '') continue;
      if (part.turnsOn) {
        const figure = make('span', 'ask__n', part.text);
        figure.style.color = colour;
        elSentence.append(figure);
      } else elSentence.append(document.createTextNode(part.text));
    }
  };

  const clear = (): void => {
    token++;
    openId = null;
    sqlOpen = false;
    probe.shown = null;
    dimGoal = 1;
    light(null, ASK_COLOURS.further);
    render();
  };

  const press = async (id: QuestionId): Promise<void> => {
    if (openId === id) {
      clear();
      return;
    }
    const mine = ++token;
    openId = id;
    probe.shown = null;
    elSentence.textContent = probe.ready ? ASK_WAITING.running : ASK_WAITING.building;
    elLine.textContent = '';
    dimGoal = 1;
    light(null, ASK_COLOURS.further);
    render();
    let opened: CatalogueDb;
    try {
      opened = await database();
    } catch (error) {
      host.problem('The catalogue database could not start', error);
      db = null;
      if (mine === token) elSentence.textContent = ASK_WAITING.unavailable;
      return;
    }
    const text = QUESTION_SQL[id];
    const placed = host.placed();
    const notDrawn = notDrawnNow(objectIds, placed);
    let columns: readonly string[];
    let rows: readonly (readonly SqlValue[])[];
    let elapsedMs: number;
    let lights: number[];
    try {
      // "drawn" is made equal to what the globe shows this second before the question runs.
      await opened.setNotDrawn(notDrawn);
      const main = await opened.query(text.sql);
      const lit = await opened.query(text.lights);
      columns = main.columns;
      rows = main.rows;
      elapsedMs = main.elapsedMs;
      lights = lit.rows.map((row) => Number(row[0]));
    } catch (error) {
      host.problem('A question did not run', error);
      if (mine === token) elSentence.textContent = ASK_WAITING.failed;
      return;
    }
    if (mine !== token) return;
    const colour =
      id in ASK_COLOURS ? ASK_COLOURS[id as keyof typeof ASK_COLOURS] : ASK_COLOURS.further;
    let parts: AnswerPart[];
    const row: AnswerRow | null = firstRow(columns, rows);
    try {
      parts = answerParts(id, row);
    } catch (error) {
      host.problem('An answer could not be put into words', error);
      parts = [{ text: ASK_WAITING.unworded, turnsOn: false }];
    }
    write(parts, colour);
    const found = litObjects(lights, indexOf, placed);
    const line = litLine(
      id,
      { total: lights.length, lit: found.indices.length, noPosition: found.noPosition },
      host.emphasise !== null,
    );
    elLine.textContent = line;
    sqlText.textContent = text.sql.trim();
    engine.textContent = engineLine(
      opened.info.engine,
      opened.info.version,
      opened.info.catalogueRows,
      elapsedMs,
    );
    // Nothing to light: nothing is lit, and the rest still recede, so the globe is seen to answer.
    light(found.indices, colour);
    dimGoal = ASK_ANSWER.dimOthers;
    emphasis = {
      dim: emphasis.dim,
      pulse: found.indices.length > 0 && !host.reducedMotion.matches ? 1 : 0,
    };
    probe.shown = {
      id,
      sentence: elSentence.textContent,
      line,
      columns,
      rows,
      lights,
      litNoradIds: found.indices.map((index) => objectIds[index] ?? 0),
      noPosition: found.noPosition,
      notDrawn,
      elapsedMs,
    };
  };

  container.addEventListener('click', (event) => {
    const button = (event.target as Element | null)?.closest('button');
    if (button === null || button === undefined) return;
    const id = button.dataset.q as QuestionId | undefined;
    if (id !== undefined) void press(id);
    else if (button === clearButton) {
      const was = openId;
      clear();
      if (was !== null) buttons.get(was)?.focus();
    } else if (button === sqlButton) {
      sqlOpen = !sqlOpen;
      render();
    }
  });

  // The keyboard's order follows the eye: from the pressed question on to "Show the SQL" and
  // "Clear", which stand above the list on screen and so before it in the document, then to the
  // question after it.
  container.addEventListener('keydown', (event) => {
    if (openId === null) return;
    if (event.key === 'Escape') {
      const was = openId;
      clear();
      buttons.get(was)?.focus();
      return;
    }
    if (event.key !== 'Tab' || event.altKey || event.ctrlKey || event.metaKey) return;
    const pressed = buttons.get(openId);
    if (pressed === undefined || pressed.offsetParent === null || box.hidden) return;
    const visible = [...buttons.values()].filter((button) => button.offsetParent !== null);
    const next = visible[visible.indexOf(pressed) + 1];
    const target = event.target;
    if (!event.shiftKey && target === pressed) {
      event.preventDefault();
      sqlButton.focus();
    } else if (!event.shiftKey && target === clearButton) {
      // After the last question the browser goes on from it.
      if (next !== undefined) {
        event.preventDefault();
        next.focus();
      } else pressed.focus();
    } else if (event.shiftKey && target === sqlButton) {
      event.preventDefault();
      pressed.focus();
    } else if (event.shiftKey && next !== undefined && target === next) {
      event.preventDefault();
      clearButton.focus();
    }
  });

  render();

  return {
    probe,
    reached() {
      database().catch((error: unknown) => {
        host.problem('The catalogue database could not start', error);
        db = null;
      });
    },
    setShown(show) {
      probe.show = show;
      const now = show > 0.5;
      if (now !== on) {
        on = now;
        container.inert = !on;
        container.classList.toggle('is-on', on);
      }
      // Leaving the section lets go of what was picked on its globe, and out of sight its view is home.
      picture?.setShown(show);
      // Leaving the section lets its answer go: the globe is the story's again.
      if (show === 0 && openId !== null) clear();
    },
    emphasis(dtS) {
      emphasis = stepEmphasis(emphasis, dimGoal, dtS, host.reducedMotion.matches);
      return emphasis;
    },
    labels,
    press,
    clear,
  };
}
