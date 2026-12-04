/**
 * The one place where this comparison reaches the orbit model.
 *
 * The comparison must compute the station's position with the code the site
 * itself uses. Everything else in this folder goes through the
 * {@link StationPropagator} interface below, so that what stands behind it
 * can be seen, and changed, in this file alone.
 *
 * Behind it stand the site's own two functions: `buildRecord`, the single
 * place where the text of an element set becomes numbers, and
 * `propagateTeme`, through which every position the site shows is computed.
 * The position is taken in the orbit model's own frame (TEME), before the
 * site turns it into the Earth-fixed frame for drawing: the published
 * trajectory is in an inertial frame, and going through the Earth-fixed frame
 * would add the Earth's rotation only to take it out again.
 */
import type { ElementSetRow, EpochMs, Vector3 } from '../../src/core/types.ts';
import { propagateTeme } from '../../src/orbit/propagate.ts';
import { buildRecord } from '../../src/orbit/record.ts';

/** An element set made ready, able to place its object at any instant. */
export interface LoadedElementSet {
  /** Epoch of the element set as the site's code reads it. */
  readonly epochMs: EpochMs;
  /**
   * Position in kilometres in the orbit model's frame (TEME) at `timeMs`.
   * Throws when the orbit model reports an error for that instant.
   */
  positionTemeKm(timeMs: EpochMs): Vector3;
}

/** What stands between the comparison and the orbit model. */
export interface StationPropagator {
  /** Named in every evidence file. */
  readonly name: string;
  /** True only when the positions come from the site's own propagation module. */
  readonly usesSiteCode: boolean;
  /** Version of the orbit library in use. */
  readonly libraryVersion: string;
  load(row: ElementSetRow): LoadedElementSet;
}

/** The adapter in use: the site's own propagation module. */
export function createStationPropagator(libraryVersion: string): StationPropagator {
  return {
    name: "the site's propagation module (src/orbit: buildRecord and propagateTeme)",
    usesSiteCode: true,
    libraryVersion,
    load(row: ElementSetRow): LoadedElementSet {
      const built = buildRecord(row);
      if (!built.ok) {
        const why =
          built.reason === 'unreadable' ? built.detail : `model error ${built.modelError}`;
        throw new Error(`the site's code refused the element set: ${why}`);
      }
      const record = built.record;
      return {
        epochMs: record.epochMs,
        positionTemeKm(timeMs: EpochMs): Vector3 {
          const placed = propagateTeme(record, timeMs);
          if (!placed.ok) {
            throw new Error(
              `the orbit model gave no position at ${new Date(timeMs).toISOString()} (${placed.reason})`,
            );
          }
          return { x: placed.position.x, y: placed.position.y, z: placed.position.z };
        },
      };
    },
  };
}
