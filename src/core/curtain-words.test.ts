import { describe, expect, it } from 'vitest';
import {
  CURTAIN_BEGINS,
  CURTAIN_CAP_MS,
  CURTAIN_FIRST_LINE,
  CURTAIN_FULL_LINE_MS,
  CURTAIN_NO_FLASH_MS,
  curtainCovers,
  curtainLeaves,
  curtainLine,
  curtainShare,
  curtainStage,
  curtainStep,
  type CurtainSteps,
} from './curtain-words.ts';

const steps = (change: Partial<CurtainSteps>): CurtainSteps => ({ ...CURTAIN_BEGINS, ...change });

describe('the curtain’s one line', () => {
  it('begins with the picture of the Earth, which the page asks for first', () => {
    expect(curtainStage(CURTAIN_BEGINS)).toBe('earth');
    expect(curtainLine(CURTAIN_BEGINS)).toBe('Fetching the picture of the Earth.');
    expect(CURTAIN_FIRST_LINE).toBe(curtainLine(CURTAIN_BEGINS));
  });

  it('names the orbit data once the Earth is no longer waited for', () => {
    expect(curtainLine(steps({ earth: 'settled' }))).toBe('Reading the orbit data.');
    expect(curtainLine(steps({ earth: 'settled', file: true }))).toBe('Reading the orbit data.');
  });

  it('names the orbit data from the start where no moving picture is drawn', () => {
    expect(curtainStage(steps({ earth: 'none' }))).toBe('data');
  });

  it('keeps to the Earth while it is waited for, though the file has arrived', () => {
    expect(curtainStage(steps({ file: true }))).toBe('earth');
  });

  it('names the computing once the orbit data has been read, with the number that was read', () => {
    const read = steps({ earth: 'settled', file: true, objects: 29_401 });
    expect(curtainStage(read)).toBe('compute');
    expect(curtainLine(read)).toBe('Computing where about 29,000 objects are this second.');
    expect(curtainLine({ ...read, objects: 31_677 })).toBe(
      'Computing where about 32,000 objects are this second.',
    );
  });

  it('names the computing even while the Earth is still on its way', () => {
    expect(curtainStage(steps({ file: true, objects: 29_401 }))).toBe('compute');
  });

  it('is one short sentence at every stage, with no dash', () => {
    for (const each of [
      CURTAIN_BEGINS,
      steps({ earth: 'settled' }),
      steps({ earth: 'settled', file: true, objects: 29_401 }),
    ]) {
      const line = curtainLine(each);
      expect(line).toMatch(/^[A-Z][^.]*\.$/);
      expect(line).not.toMatch(/[\u2013\u2014]/);
      expect(line.length).toBeLessThan(60);
    }
  });
});

describe('the curtain’s progress line', () => {
  it('counts the steps that have ended, and nothing else', () => {
    expect(curtainShare(CURTAIN_BEGINS)).toBeCloseTo(1 / 5);
    expect(curtainShare(steps({ earth: 'settled' }))).toBeCloseTo(2 / 5);
    expect(curtainShare(steps({ earth: 'settled', file: true }))).toBeCloseTo(3 / 5);
    expect(curtainShare(steps({ earth: 'settled', file: true, objects: 29_401 }))).toBeCloseTo(
      4 / 5,
    );
  });

  it('is full only when the points are ready', () => {
    const ready = steps({ earth: 'settled', file: true, objects: 29_401, live: true });
    expect(curtainShare(ready)).toBe(1);
    expect(curtainShare({ ...ready, live: false })).toBeLessThan(1);
  });

  it('does not count a picture of the Earth that this visit does not draw', () => {
    expect(curtainShare(steps({ earth: 'none' }))).toBeCloseTo(1 / 4);
    expect(curtainShare(steps({ earth: 'none', file: true, objects: 29_401, live: true }))).toBe(1);
  });

  it('keeps a visit without a moving picture at four steps, whatever is said of the Earth later', () => {
    // The small pictures are still fetched on such a visit, and the page says when that ended.
    const none = curtainStep(CURTAIN_BEGINS, { earth: 'none' });
    const later = curtainStep(none, { earth: 'settled' });
    expect(later.earth).toBe('none');
    expect(curtainShare(later)).toBeCloseTo(1 / 4);
    const shares = [{ file: true }, { objects: 29_401 }, { live: true }].reduce<{
      at: CurtainSteps;
      seen: number[];
    }>(
      (so, change) => {
        const at = curtainStep(curtainStep(so.at, change), { earth: 'settled' });
        return { at, seen: [...so.seen, curtainShare(at)] };
      },
      { at: later, seen: [] },
    );
    expect(shares.seen).toEqual([0.5, 0.75, 1]);
  });

  it('takes every other change as the page reports it', () => {
    expect(curtainStep(CURTAIN_BEGINS, { earth: 'settled' }).earth).toBe('settled');
    expect(curtainStep(steps({ earth: 'settled' }), { file: true })).toEqual(
      steps({ earth: 'settled', file: true }),
    );
  });

  it('never goes back as steps end, in whichever order they end', () => {
    const orders: Partial<CurtainSteps>[][] = [
      [{ earth: 'settled' }, { file: true }, { objects: 29_401 }, { live: true }],
      [{ file: true }, { objects: 29_401 }, { earth: 'settled' }, { live: true }],
      [{ earth: 'none' }, { file: true }, { objects: 29_401 }, { live: true }],
    ];
    for (const order of orders) {
      let now = CURTAIN_BEGINS;
      let share = curtainShare(now);
      for (const change of order) {
        now = { ...now, ...change };
        expect(curtainShare(now)).toBeGreaterThanOrEqual(share);
        share = curtainShare(now);
      }
      expect(share).toBe(1);
    }
  });
});

describe('where the curtain is put up', () => {
  it('covers a visit that begins at the first screen', () => {
    expect(curtainCovers({ search: '', hash: '' })).toBe(true);
    expect(curtainCovers({ search: '?probe', hash: '' })).toBe(true);
    expect(curtainCovers({ search: '?picture=lighter', hash: '#' })).toBe(true);
    expect(curtainCovers({ search: '?picture=still', hash: '#now' })).toBe(true);
  });

  it('is not put up at the dashboard’s own address', () => {
    expect(curtainCovers({ search: '?view=dashboard', hash: '' })).toBe(false);
    expect(curtainCovers({ search: '?probe&view=dashboard', hash: '' })).toBe(false);
    expect(curtainCovers({ search: '?view=dashboards', hash: '' })).toBe(true);
  });

  it('is not put up at an address that names another place', () => {
    for (const hash of ['#whose', '#how', '#overhead', '#ask', '#foot', '#anything']) {
      expect(curtainCovers({ search: '', hash })).toBe(false);
    }
  });
});

describe('how the curtain leaves', () => {
  it('is cut when it has stood too briefly to be read, and lifted from then on', () => {
    expect(curtainLeaves(0, false)).toBe('cut');
    expect(curtainLeaves(CURTAIN_NO_FLASH_MS - 1, false)).toBe('cut');
    expect(curtainLeaves(CURTAIN_NO_FLASH_MS, false)).toBe('lift');
    expect(curtainLeaves(CURTAIN_CAP_MS, false)).toBe('lift');
  });

  it('is always cut for a visitor who asked for reduced motion', () => {
    expect(curtainLeaves(0, true)).toBe('cut');
    expect(curtainLeaves(CURTAIN_CAP_MS, true)).toBe('cut');
  });

  it('keeps the times the owner set: gone 4 seconds after the visit began', () => {
    expect(CURTAIN_CAP_MS).toBe(4000);
    expect(CURTAIN_NO_FLASH_MS).toBeLessThan(CURTAIN_CAP_MS / 4);
    expect(CURTAIN_FULL_LINE_MS).toBeLessThan(CURTAIN_NO_FLASH_MS);
  });
});
