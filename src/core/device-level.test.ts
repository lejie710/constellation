import { describe, expect, it } from 'vitest';
import {
  drawsPicture,
  fitEarth,
  LEVELS,
  mixEarth,
  PHONE_QUERY,
  pickLevel,
  PictureWatch,
  pixelRatioFor,
  settingsOf,
  SIDEWAYS_QUERY,
  steppedDown,
  type DeviceFacts,
} from './device-level.ts';

const DESK: DeviceFacts = {
  asked: null,
  webgl: true,
  coarsePointer: false,
  threads: 16,
  memoryGb: 8,
};

describe('which picture a device gets', () => {
  it('gives a desk with a mouse the full picture', () => {
    expect(pickLevel(DESK)).toEqual({ level: 'full', reason: { kind: 'none' } });
  });

  it('gives a touch device the lighter picture', () => {
    expect(pickLevel({ ...DESK, coarsePointer: true })).toEqual({
      level: 'lighter',
      reason: { kind: 'touch' },
    });
  });

  it('gives a device of at most 4 threads the lighter picture, and one of 5 the full', () => {
    expect(pickLevel({ ...DESK, threads: 4 })).toEqual({
      level: 'lighter',
      reason: { kind: 'threads', threads: 4 },
    });
    expect(pickLevel({ ...DESK, threads: 5 }).level).toBe('full');
  });

  it('gives a device of at most 4 GB the lighter picture, and one of 8 the full', () => {
    expect(pickLevel({ ...DESK, memoryGb: 4 })).toEqual({
      level: 'lighter',
      reason: { kind: 'memory', memoryGb: 4 },
    });
    expect(pickLevel({ ...DESK, memoryGb: 8 }).level).toBe('full');
  });

  it('does not take a figure the browser does not report for a weak device', () => {
    expect(pickLevel({ ...DESK, threads: 0, memoryGb: 0 }).level).toBe('full');
  });

  it('shows still pictures where the browser cannot draw, whatever the address asks', () => {
    expect(pickLevel({ ...DESK, webgl: false })).toEqual({
      level: 'still',
      reason: { kind: 'no-webgl' },
    });
    expect(pickLevel({ ...DESK, webgl: false, asked: 'full' }).level).toBe('still');
  });

  it('takes a level the address asks for, and ignores a word that is not a level', () => {
    for (const level of ['full', 'lighter', 'lightest', 'still'] as const) {
      expect(pickLevel({ ...DESK, coarsePointer: true, asked: level })).toEqual({
        level,
        reason: { kind: 'asked' },
      });
    }
    expect(pickLevel({ ...DESK, asked: 'fastest' }).level).toBe('full');
  });
});

describe('what a level changes', () => {
  it('keeps the approved settings', () => {
    expect(LEVELS).toEqual({
      full: { pixelRatio: 2, trailSegments: 10, intervalMs: 1000, domeMs: 100, renderEvery: 1 },
      lighter: { pixelRatio: 1.5, trailSegments: 5, intervalMs: 2000, domeMs: 250, renderEvery: 1 },
      lightest: { pixelRatio: 1, trailSegments: 0, intervalMs: 2000, domeMs: 500, renderEvery: 2 },
    });
  });

  it('computes the numbers of a still picture every second', () => {
    expect(settingsOf('still').intervalMs).toBe(1000);
  });

  it('caps the canvas by the level and never draws more than the screen has', () => {
    expect(pixelRatioFor('lighter', 3)).toBe(1.5);
    expect(pixelRatioFor('lightest', 3)).toBe(1);
    expect(pixelRatioFor('full', 3)).toBe(2);
    expect(pixelRatioFor('lighter', 1)).toBe(1);
    expect(pixelRatioFor('full', 0)).toBe(1);
  });

  it('names its layouts by window, never by device', () => {
    expect(PHONE_QUERY).toBe('(max-width: 760px)');
    expect(SIDEWAYS_QUERY).toBe(
      '(orientation: landscape) and (max-height: 500px) and (pointer: coarse)',
    );
  });
});

describe('which frames draw a picture', () => {
  it('draws every frame at the full and the lighter picture', () => {
    for (let frame = 0; frame < 4; frame++) {
      expect(drawsPicture('full', 60, frame)).toBe(true);
      expect(drawsPicture('lighter', 60, frame)).toBe(true);
    }
  });

  it('draws every second frame at the lightest picture while the page runs fast', () => {
    expect([0, 1, 2, 3].map((frame) => drawsPicture('lightest', 60, frame))).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it('draws every frame at the lightest picture on a page that runs under 56 frames a second', () => {
    expect([0, 1, 2, 3].every((frame) => drawsPicture('lightest', 55.9, frame))).toBe(true);
    expect(drawsPicture('lightest', 56, 1)).toBe(false);
  });

  it('draws nothing for a still picture', () => {
    expect(drawsPicture('still', 60, 0)).toBe(false);
  });
});

/** Runs the watch for a number of seconds at a steady rate; returns whether it ever asked to step down. */
const run = (watch: PictureWatch, fromMs: number, seconds: number, fps: number): boolean => {
  let asked = false;
  const frames = Math.round(seconds * fps);
  for (let i = 0; i <= frames; i++) {
    if (watch.frame(fromMs + (i * 1000) / fps, 1 / fps, true)) asked = true;
  }
  return asked;
};

describe('the page measuring its own pictures', () => {
  it('asks to step down after two windows in a row under 27 pictures a second', () => {
    const watch = new PictureWatch();
    expect(run(watch, 0, 3.2, 20)).toBe(false);
    expect(run(new PictureWatch(), 0, 6.5, 20)).toBe(true);
  });

  it('does not ask at 27 pictures a second or more', () => {
    const watch = new PictureWatch();
    expect(run(watch, 0, 12, 28)).toBe(false);
    expect(Math.round(watch.lastRate ?? 0)).toBe(28);
  });

  it('starts again after one good window', () => {
    const watch = new PictureWatch();
    expect(run(watch, 0, 3.1, 20)).toBe(false);
    expect(run(watch, 3200, 3.1, 60)).toBe(false);
    expect(run(watch, 6400, 3.1, 20)).toBe(false);
  });

  it('counts pictures, not animation frames', () => {
    const watch = new PictureWatch();
    let asked = false;
    // 60 frames a second, a picture on every third: 20 pictures a second.
    for (let i = 0; i <= 420; i++) {
      if (watch.frame((i * 1000) / 60, 1 / 60, i % 3 === 0)) asked = true;
    }
    expect(asked).toBe(true);
  });

  it('takes a long frame for a pause and begins a new window', () => {
    const watch = new PictureWatch();
    run(watch, 0, 2.9, 20);
    expect(watch.frame(60_000, 0.25, true)).toBe(false);
    expect(run(watch, 60_000, 3.1, 20)).toBe(false);
    expect(watch.lastRate).not.toBeNull();
  });
});

describe('stepping down', () => {
  it('takes the lighter picture to the lightest once, with the measured rate as the reason', () => {
    expect(steppedDown({ level: 'lighter', reason: { kind: 'touch' } }, 21)).toEqual({
      level: 'lightest',
      reason: { kind: 'measured', rate: 21 },
    });
  });

  it('leaves every other level, and a level the address asked for, where it is', () => {
    const full = { level: 'full', reason: { kind: 'none' } } as const;
    const lightest = { level: 'lightest', reason: { kind: 'measured', rate: 20 } } as const;
    const asked = { level: 'lighter', reason: { kind: 'asked' } } as const;
    expect(steppedDown(full, 10)).toBe(full);
    expect(steppedDown(lightest, 10)).toBe(lightest);
    expect(steppedDown(asked, 10)).toBe(asked);
  });
});

describe('the room for the Earth on a phone', () => {
  it('centres the Earth in the room and keeps it within 82 percent of the width', () => {
    expect(fitEarth(200, 900, 430)).toEqual({ centreYPx: 550, diameterPx: 353 });
  });

  it('keeps it within 76 percent of a low room', () => {
    expect(fitEarth(300, 628, 430)).toEqual({ centreYPx: 464, diameterPx: 228 });
  });

  it('never takes the room for less than 80 pixels', () => {
    expect(fitEarth(500, 400, 430).diameterPx).toBe(61);
  });

  it('goes from one place to another in a straight line', () => {
    expect(
      mixEarth({ centreYPx: 100, diameterPx: 200 }, { centreYPx: 300, diameterPx: 100 }, 0.25),
    ).toEqual({ centreYPx: 150, diameterPx: 175 });
  });
});
