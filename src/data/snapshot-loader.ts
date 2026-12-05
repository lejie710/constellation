/**
 * Fetches the snapshot files the page ships with, from `data/<name>` beside
 * the page. These are the only requests the first screen makes besides the
 * page's own files, and all of them go to the page's own address.
 */
import { SNAPSHOT_FILES, type SnapshotMeta } from '../core/snapshot.ts';

/** The address of a snapshot file, relative to the page. */
export function snapshotUrl(file: keyof typeof SNAPSHOT_FILES): string {
  return `data/${SNAPSHOT_FILES[file]}`;
}

async function get(url: string): Promise<Response> {
  const response = await fetch(url);
  if (!response.ok) {
    throw new Error(`${url} answered ${String(response.status)}`);
  }
  return response;
}

/** The manifest: dates and the counts the page states. */
export async function fetchMeta(): Promise<SnapshotMeta> {
  return (await (await get(snapshotUrl('meta'))).json()) as SnapshotMeta;
}

/**
 * The columns of the element sets an orbit is computed from, as the text the
 * orbit worker reads with `loadColumns`: the form that arrives soonest.
 */
export async function fetchElementOrbit(): Promise<string> {
  return (await get(snapshotUrl('elementOrbit'))).text();
}

/** The other columns of the element sets, the names among them, for `elementFacts`. */
export async function fetchElementOther(): Promise<string> {
  return (await get(snapshotUrl('elementOther'))).text();
}

/** What each drawn object is, as text for `parseDrawnCsv`. */
export async function fetchDrawnCsv(): Promise<string> {
  return (await get(snapshotUrl('drawn'))).text();
}

/** Payloads and rocket bodies in orbit year by year, as text for `parseHistoryCsv`. */
export async function fetchHistoryCsv(): Promise<string> {
  return (await get(snapshotUrl('history'))).text();
}

/** A picture of the Earth from `earth/<name>` beside the page, decoded and ready to draw. */
export async function fetchEarthImage(name: string): Promise<HTMLImageElement> {
  const image = new Image();
  image.decoding = 'async';
  image.src = `earth/${name}`;
  await image.decode();
  return image;
}
