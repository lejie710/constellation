import { describe, expect, it } from 'vitest';
import { abovePose, askPose } from '../scene/camera-pose.ts';
import { ASK_ANSWER, ASK_VIEW } from '../scene/constants.ts';
import {
  ASK_HAND_OVER,
  askSegment,
  askShares,
  litObjects,
  litSizePx,
  NO_EMPHASIS,
  notDrawnNow,
  stepEmphasis,
} from './ask-plan.ts';

describe('the hand-over from the dashboard to the questions', () => {
  it('lets the ring, its label and the trails go with the camera, later than the points change', () => {
    for (const scrolled of [0, 0.05, 0.165, 0.3, 0.45, 0.55, 1]) {
      const shares = askShares(scrolled, false);
      expect(shares.leaves).toBe(shares.camera);
    }
    // At 30 percent of the stretch the points have all but changed; the ring is little more than half gone.
    const early = askShares(0.3, false);
    expect(early.look).toBeGreaterThan(0.9);
    expect(early.leaves).toBeLessThan(0.65);
    expect(early.leaves).toBeGreaterThan(0.5);
  });

  it('has not begun at the start and is complete by its declared share', () => {
    expect(askShares(0, false)).toEqual({
      hand: 0,
      camera: 0,
      leaves: 0,
      dashboardKeeps: 1,
      look: 0,
      show: 0,
    });
    expect(askShares(ASK_HAND_OVER.doneBy, false)).toEqual({
      hand: 1,
      camera: 1,
      leaves: 1,
      dashboardKeeps: 0,
      look: 1,
      show: 1,
    });
    expect(askShares(1, false).show).toBe(1);
  });

  it('takes the dashboard’s words away before the questions’ words come', () => {
    for (let share = 0; share <= 1; share += 0.01) {
      const at = askShares(share, false);
      expect(at.dashboardKeeps === 0 || at.show === 0).toBe(true);
    }
  });

  it('is one cut for a visitor who asked for reduced motion', () => {
    expect(askShares(ASK_HAND_OVER.reducedCutAt - 0.01, true).hand).toBe(0);
    expect(askShares(ASK_HAND_OVER.reducedCutAt, true)).toEqual({
      hand: 1,
      camera: 1,
      leaves: 1,
      dashboardKeeps: 0,
      look: 1,
      show: 1,
    });
  });

  it('follows the scroll as a stretch, so the cut is made in one place', () => {
    expect(askSegment(4000, 630)).toEqual({
      name: 'ask',
      startPx: 4000,
      lengthPx: 630,
      reducedMotion: 'follow',
    });
  });
});

describe('an answer’s emphasis', () => {
  it('lets the dust recede towards its goal and reach it', () => {
    let now = NO_EMPHASIS;
    const first = stepEmphasis(now, ASK_ANSWER.dimOthers, 1 / 60, false);
    expect(first.dim).toBeLessThan(1);
    expect(first.dim).toBeGreaterThan(ASK_ANSWER.dimOthers);
    for (let frame = 0; frame < 240; frame++) {
      now = stepEmphasis(now, ASK_ANSWER.dimOthers, 1 / 60, false);
    }
    expect(now.dim).toBe(ASK_ANSWER.dimOthers);
  });

  it('lets the pulse of an arrival fall away to nothing', () => {
    let now = { dim: 1, pulse: 1 };
    now = stepEmphasis(now, 1, 0.5, false);
    expect(now.pulse).toBeCloseTo(Math.exp(-0.5 * ASK_ANSWER.pulseRate), 10);
    for (let frame = 0; frame < 600; frame++) now = stepEmphasis(now, 1, 1 / 60, false);
    expect(now.pulse).toBe(0);
  });

  it('is where it ends at once with reduced motion', () => {
    expect(stepEmphasis({ dim: 1, pulse: 1 }, ASK_ANSWER.dimOthers, 1 / 60, true)).toEqual({
      dim: ASK_ANSWER.dimOthers,
      pulse: 0,
    });
  });

  it('draws a few objects larger than many', () => {
    expect(litSizePx(1)).toBe(ASK_ANSWER.fewSizePx);
    expect(litSizePx(ASK_ANSWER.fewAtMost)).toBe(ASK_ANSWER.fewSizePx);
    expect(litSizePx(ASK_ANSWER.fewAtMost + 1)).toBe(ASK_ANSWER.sizePx);
    expect(litSizePx(0)).toBe(ASK_ANSWER.sizePx);
  });
});

describe('which of an answer’s objects the picture has', () => {
  const ids = new Uint32Array([10, 20, 30, 40]);
  const indexOf = (noradId: number): number => ids.indexOf(noradId);
  const placed = new Uint8Array([1, 0, 1, 1]);

  it('lights the placed ones and counts the ones with no position', () => {
    expect(litObjects([10, 20, 30, 99], indexOf, placed)).toEqual({
      indices: [0, 2],
      noPosition: 1,
    });
  });

  it('lights nothing before the first answer of the orbit worker', () => {
    expect(litObjects([10, 20], indexOf, null)).toEqual({ indices: [], noPosition: 2 });
  });

  it('names the objects with an element set that are not drawn this second', () => {
    expect(notDrawnNow(ids, placed)).toEqual([20]);
    expect(notDrawnNow(ids, null)).toEqual([]);
  });
});

describe('the camera of the questions', () => {
  it('stands the declared offsets from the observer, with no float when none is asked for', () => {
    expect(askPose(5.4141, 100.3288, 0, 77)).toEqual(
      abovePose(
        5.4141 + ASK_VIEW.latitudeDeg,
        100.3288 + ASK_VIEW.longitudeDeg,
        ASK_VIEW.distance,
        ASK_VIEW.fovDeg,
        ASK_VIEW.shiftX,
      ),
    );
  });

  it('stays clear of the pole for an observer far north', () => {
    const pose = askPose(78, 15, 0, 0);
    expect(pose).toEqual(
      abovePose(
        80,
        15 + ASK_VIEW.longitudeDeg,
        ASK_VIEW.distance,
        ASK_VIEW.fovDeg,
        ASK_VIEW.shiftX,
      ),
    );
  });
});
