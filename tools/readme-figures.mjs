// Holds the README's figures to the files they come from.
//
//   node tools/readme-figures.mjs
//
// Each figure the README states is worked out here from its source: the
// snapshot's record (data/snapshot/meta.json), the answers the pipeline wrote
// (data/snapshot/answers.json), the figures of "How we know it is right"
// (src/generated/proof.json, itself held to the evidence by
// tools/write-proof.mjs --check) and the evidence files of the measurements.
// The figure is written as the words the README uses, and the README must
// contain those words exactly. A figure typed differently in the README, or
// left there after its source has changed, is then a missing phrase: the
// script prints a line beginning with FAILED for it and exits 1.
//
// What this does not do: it does not find a number the README states that is
// not in the list below. A new figure in the README needs a new entry here.
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const text = (path) => readFileSync(resolve(ROOT, path), 'utf8');
const json = (path) => JSON.parse(text(path));

/** A whole number with commas between its thousands: 29401 gives "29,401". */
const count = (value) => {
  if (!Number.isInteger(value)) throw new Error(`not a whole number: ${String(value)}`);
  return String(value).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
};
/** A share as a percentage with one decimal place: "66.1". */
const percent = (part, whole) => ((100 * part) / whole).toFixed(1);
/** A day as the README writes it: "1 December 2026". */
const MONTHS =
  'January February March April May June July August September October November December'.split(
    ' ',
  );
const day = (iso) =>
  `${String(Number(iso.slice(8, 10)))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}`;

const META = 'data/snapshot/meta.json';
const ANSWERS = 'data/snapshot/answers.json';
const PROOF = 'src/generated/proof.json';
const ACCOUNTING = 'data/snapshot/accounting.json';
const PAINT = 'evidence/first-paint/report.json';
const LIVE = 'evidence/first-paint/live.json';
const LIVE_EARLIER = 'evidence/first-paint/live-2026-12-07.json';
const DESK = 'evidence/frame-rate/desktop.json';
const PHONE = 'evidence/phone/frame-rate.json';
const PROVED = 'evidence/tests-can-fail/report.json';
const RULES = 'tools/rule-breaks.json';

const meta = json(META);
const counts = meta.counts;
const answers = Object.fromEntries(
  json(ANSWERS).answers.map((answer) => [
    answer.id,
    Object.fromEntries(answer.columns.map((column, at) => [column, answer.rows[0][at]])),
  ]),
);
const proof = json(PROOF);
const accounting = json(ACCOUNTING);
const paint = json(PAINT);
const desk = json(DESK);
const phone = json(PHONE);

const figures = [];
const figure = (source, phrase) => figures.push({ source, phrase });

// ---- what is in orbit and what is drawn
figure(META, `${count(counts.catalogued)} objects have been catalogued`);
figure(META, `${count(counts.in_earth_orbit)} are still in Earth orbit`);
figure(META, `The page draws ${count(counts.drawn)} of them`);
figure(META, `The other ${count(counts.in_earth_orbit - counts.drawn)} are counted`);
figure(
  META,
  `${count(counts.not_drawn_by_class.payload_not_working)} satellites recorded as not working`,
);
figure(
  META,
  `${count(counts.not_drawn_by_class.payload_status_not_recorded)} with no status recorded`,
);
figure(META, `${count(counts.not_drawn_by_class.debris)} pieces of debris`);
figure(META, `${count(counts.not_drawn_by_class.rocket_body)} rocket bodies`);
figure(META, `${count(counts.not_drawn_by_class.payload_working)} working satellites`);
figure(META, `${count(counts.not_drawn_by_class.unknown)} objects of unknown type`);
figure(META, `downloaded on ${day(meta.elements_retrieved_utc)}`);
figure(META, `catalogue's last day is ${day(meta.catalogue_dates.last_decay)}`);

// ---- whose they are, how recent, how much is junk
const starlink = answers.starlink_share;
figure(
  ANSWERS,
  `${count(starlink.starlink_drawn)} of the ${count(starlink.working_drawn)} working satellites drawn (${percent(starlink.starlink_drawn, starlink.working_drawn)} percent)`,
);
figure(
  ANSWERS,
  `${count(starlink.starlink_catalogued)} of ${count(starlink.working_catalogued)} (${percent(starlink.starlink_catalogued, starlink.working_catalogued)} percent)`,
);
const since = answers.working_launched_since;
figure(
  ANSWERS,
  `${count(since.launched_since)} of those ${count(since.working_drawn)} (${percent(since.launched_since, since.working_drawn)} percent) were launched in ${String(since.since_year)} or later`,
);
const junk = answers.junk_share;
figure(
  ANSWERS,
  `${count(junk.junk)} of the ${count(junk.in_earth_orbit)} (${percent(junk.junk, junk.in_earth_orbit)} percent)`,
);
figure(
  ANSWERS,
  `${count(junk.debris)} pieces of debris, ${count(junk.rocket_bodies)} rocket bodies and ${count(junk.not_working)} satellites recorded as not working`,
);

// ---- how we know it is right
figure(PROOF, `${String(proof.orbit.passed)} of ${String(proof.orbit.cases)} published cases`);
figure(PROOF, `case ${proof.orbit.missedCases.join(', ')}`);
const station = proof.station;
// Complete once every required day is counted; until then the README says "not complete".
const stationComplete = station.result !== 'incomplete';
figure(
  PROOF,
  `${String(station.daysCounted)} of ${String(station.daysRequired)} days, ${stationComplete ? 'complete' : 'not complete'}`,
);
figure(
  PROOF,
  `${count(station.samplesCounted)} samples, the largest difference ${station.largestKm.toFixed(2)} km against a limit of ${String(station.toleranceKm)} km`,
);
// A sample beyond the limit on a counted day makes the measure a miss before it is complete,
// and "already" is said only until it is complete.
const beyond = station.beyondToleranceCounted;
if (stationComplete && (station.result === 'miss') !== beyond > 0) {
  throw new Error(`${PROOF}: the station's result and its samples beyond the limit disagree.`);
}
if (beyond > 0) {
  figure(
    PROOF,
    `${stationComplete ? 'complete, and a miss' : 'already a miss'}: ${count(beyond)} ${beyond === 1 ? 'sample is' : 'samples are'} beyond the limit`,
  );
}
for (const one of station.days) {
  const beyondWords = !one.counted
    ? ''
    : one.beyondTolerance === 0
      ? ', none beyond the limit'
      : `, ${count(one.beyondTolerance)} of them beyond the limit`;
  figure(
    PROOF,
    `${count(one.samples)} samples, largest ${one.largestKm.toFixed(2)} km, on ${day(one.date)}${beyondWords}`,
  );
}
// What the README says of a counted day with a sample beyond the limit, from that day's own file.
const dayAndMonth = (iso) => day(iso).slice(0, -5);
const countedDays = station.days.filter((one) => one.counted);
const firstCounted = countedDays[0];
for (const one of countedDays.filter((each) => each.beyondTolerance > 0)) {
  const source = `evidence/station/${one.date}.json`;
  const { summary, samples, declared } = json(source).computation;
  const fileAge = summary.trajectory_file_age_hours;
  figure(
    source,
    `On ${dayAndMonth(one.date)} NASA's file was ${fileAge.smallest.toFixed(1)} to ${fileAge.largest.toFixed(1)} hours old at the samples`,
  );
  const sideways = Math.max(
    ...[summary.radial_km, summary.cross_track_km].flatMap((part) => [
      Math.abs(part.smallest),
      Math.abs(part.largest),
    ]),
  );
  // Rounded up, so that "within" stays true of the figure as written.
  figure(
    source,
    `across it and in height it stays within ${(Math.ceil(sideways * 100) / 100).toFixed(2)} km`,
  );
  figure(
    source,
    `from ${samples[0].difference_km.toFixed(2)} km at the first sample to ${samples.at(-1).difference_km.toFixed(2)} km at the last`,
  );
  const over = samples.filter((sample) => sample.difference_km > declared.tolerance_km);
  if (over.length !== one.beyondTolerance) {
    throw new Error(`${source} and ${PROOF} do not count the same samples beyond the limit.`);
  }
  const fileAges = over.map((sample) => sample.trajectory_file_age_hours);
  const setAges = over.map((sample) => sample.element_set_age_hours);
  figure(
    source,
    `the ${count(over.length)} are among the last ${count(samples.length - samples.indexOf(over[0]))} samples, where the file was ${Math.min(...fileAges).toFixed(1)} to ${Math.max(...fileAges).toFixed(1)} hours old and the element set ${Math.min(...setAges).toFixed(1)} to ${Math.max(...setAges).toFixed(1)} hours past its epoch`,
  );
  if (firstCounted !== one) {
    const firstSource = `evidence/station/${firstCounted.date}.json`;
    const firstAge = json(firstSource).computation.summary.trajectory_file_age_hours;
    figure(
      firstSource,
      `against ${firstAge.smallest.toFixed(1)} to ${firstAge.largest.toFixed(1)} hours on ${dayAndMonth(firstCounted.date)}`,
    );
  }
  // The file's age on every other counted day, each from that day's own file.
  for (const other of countedDays.filter((each) => each !== one && each !== firstCounted)) {
    const otherSource = `evidence/station/${other.date}.json`;
    const otherAge = json(otherSource).computation.summary.trajectory_file_age_hours;
    figure(
      otherSource,
      `and ${otherAge.smallest.toFixed(1)} to ${otherAge.largest.toFixed(1)} hours on ${dayAndMonth(other.date)}`,
    );
  }
}
figure(PROOF, `amended on ${day(station.amendedOn)}`);
figure(
  PROOF,
  `${String(proof.pipeline.filesCompared)} output files, ${String(proof.pipeline.filesDifferent)} different`,
);
const rule = (id) => accounting.rules.find((one) => one.id === id).rows;
figure(
  ACCOUNTING,
  `${count(accounting.rows_read)} element sets read, ${count(accounting.rows_kept)} kept, ${count(rule('duplicate'))} merged as second copies, ${count(rule('docked'))} dropped as docked, ${count(accounting.unaccounted)} unaccounted`,
);
figure(
  ACCOUNTING,
  `${count(accounting.catalogue.rows_read)} catalogue rows read and ${count(accounting.catalogue.rows_kept)} kept`,
);
figure(
  PROOF,
  `${(100 * proof.grid.surfaceWithoutNameShare).toFixed(1)} percent of the Earth's surface`,
);

// ---- frame rate
const deskCases = desk.runs.flatMap((run) => Object.values(run.cases));
const lowest = Math.min(...deskCases.map((one) => one.picturesPerSecond));
const highest = Math.max(...deskCases.map((one) => one.picturesPerSecond));
const longest = Math.max(...deskCases.map((one) => one.longestFrameMs));
figure(
  DESK,
  `${String(lowest)} to ${String(highest)} frames per second in every case of ${String(desk.runs.length)} runs, the longest frame ${String(longest)} ms, with ${count(desk.objects)} objects drawn`,
);
figure(DESK, desk.passes ? 'met, headless' : 'missed, headless');
const PHONE_PARTS = [
  'firstScreen',
  'dashboard',
  'answerLit',
  'scrollDown',
  'scrollUp',
  'quickDown',
  'quickUp',
];
const phoneAt = (rate) => {
  const found = phone.cases.find((one) => one.rate === rate);
  return PHONE_PARTS.map((part) => found[part].picturesPerSecond);
};
const target = phone.target_pictures_per_second;
figure(
  PHONE,
  `slowed four times, the lowest figure is ${String(Math.min(...phoneAt(4)))} frames per second`,
);
const under = phoneAt(6).filter((value) => value < target);
figure(
  PHONE,
  `slowed six times, ${String(under.length)} scrolling figures are under ${String(target)} (${[...under].sort((a, b) => a - b).join(', ')})`,
);

// ---- first paint
const paintCase = (compression, throttled) =>
  paint.cases.find((one) => one.compression === compression && one.throttled === throttled);
const gzip = paintCase('gzip, level 6', true);
const brotli = paintCase('brotli, quality 11', true);
const none = paintCase('none', true);
const open = paintCase('gzip, level 6', false);
// The local measurement is of the page with its opening curtain: the sentence, the Earth and the
// points are each timed from when a visitor can see them. A case is judged by its slowest run,
// the sentence and the Earth against the one limit they share, and a miss is written as a miss.
const paintEarthLimit = paint.limits.throttled.earthMs;
const paintPointsLimit = paint.limits.throttled.pointsMs;
const openLimit = paint.limits.unthrottled.pointsMs;
const byHowMuch = (ms, limit) => (ms > limit ? `a miss by ${count(ms - limit)} ms` : 'met');
/** The sentence and the Earth of a throttled case, in one clause: "each a miss by 1,480 ms". */
const sharedVerdict = (one) => {
  const sentenceOver = one.worstSentenceMs - paintEarthLimit;
  const earthOver = one.worstEarthMs - paintEarthLimit;
  if (sentenceOver > 0 && earthOver > 0) {
    return sentenceOver === earthOver
      ? `each a miss by ${count(earthOver)} ms`
      : `a miss by ${count(sentenceOver)} and ${count(earthOver)} ms`;
  }
  if (sentenceOver > 0) return `the sentence a miss by ${count(sentenceOver)} ms, the Earth met`;
  if (earthOver > 0) return `the sentence met, the Earth a miss by ${count(earthOver)} ms`;
  return 'both met';
};
/** A throttled case's three parts, judged together: "the sentence and the Earth a miss, the points met". */
const threeVerdict = (one) => {
  const sentence = one.worstSentenceMs > paintEarthLimit;
  const earth = one.worstEarthMs > paintEarthLimit;
  const points = one.worstPointsMs > paintPointsLimit;
  if (sentence && earth && points) return 'a miss in all three';
  if (!sentence && !earth && !points) return 'met in all three';
  const first =
    sentence && earth
      ? 'the sentence and the Earth a miss'
      : !sentence && !earth
        ? 'the sentence and the Earth met'
        : `the sentence ${sentence ? 'a miss' : 'met'}, the Earth ${earth ? 'a miss' : 'met'}`;
  return `${first}, the points ${points ? 'a miss' : 'met'}`;
};
const three = (one) =>
  `${count(one.worstSentenceMs)}, ${count(one.worstEarthMs)} and ${count(one.worstPointsMs)} ms`;
figure(
  PAINT,
  `the sentence readable at ${count(gzip.worstSentenceMs)} ms and the Earth fully shown at ${count(gzip.worstEarthMs)} ms, ${sharedVerdict(gzip)}`,
);
figure(
  PAINT,
  `the points seen moving at ${count(gzip.worstPointsMs)} ms, ${gzip.worstPointsMs > paintPointsLimit ? 'a miss' : 'met'}`,
);
figure(
  PAINT,
  `the sentence readable at ${count(gzip.worstSentenceMs)} ms against ${count(paintEarthLimit)}, ${byHowMuch(gzip.worstSentenceMs, paintEarthLimit)}; the Earth fully shown at ${count(gzip.worstEarthMs)} ms, ${byHowMuch(gzip.worstEarthMs, paintEarthLimit)}; the points seen moving at ${count(gzip.worstPointsMs)} ms against ${count(paintPointsLimit)}: ${gzip.worstPointsMs > paintPointsLimit ? 'a miss' : 'met'}`,
);
figure(PAINT, `${three(brotli)} with brotli: ${threeVerdict(brotli)}`);
figure(PAINT, `${three(none)} with no compression: ${threeVerdict(none)}`);
figure(
  PAINT,
  `${count(open.worstPointsMs)} ms on an unthrottled connection, against ${count(openLimit)}: ${open.worstPointsMs > openLimit ? 'a miss' : 'met'}`,
);
// The page can be live before a visitor sees it, while the curtain is still lifting.
if (open.worstPointsLiveMs < open.worstPointsMs) {
  figure(PAINT, `the page had drawn the points by ${count(open.worstPointsLiveMs)} ms`);
}
const sentenceOver = gzip.worstSentenceMs - paintEarthLimit;
const earthOverLocal = gzip.worstEarthMs - paintEarthLimit;
if (sentenceOver <= 0 || earthOverLocal <= 0) {
  throw new Error(
    'The local sentence or Earth is inside its limit: the README words them as misses, and its words must change.',
  );
}
figure(
  PAINT,
  sentenceOver === earthOverLocal
    ? `outside their limit by ${count(earthOverLocal)} ms each`
    : `outside their limit by ${count(sentenceOver)} and ${count(earthOverLocal)} ms`,
);
figure(
  PAINT,
  gzip.worstPointsMs > paintPointsLimit
    ? `the points are outside theirs by ${count(gzip.worstPointsMs - paintPointsLimit)} ms`
    : `the points are inside theirs by ${count(paintPointsLimit - gzip.worstPointsMs)} ms`,
);
figure(
  PAINT,
  open.worstPointsMs > openLimit
    ? `the unthrottled case outside its own by ${count(open.worstPointsMs - openLimit)} ms`
    : `the unthrottled case inside its own by ${count(openLimit - open.worstPointsMs)} ms`,
);
// Without compression the README says only what was measured: the points' limit is missed by
// far, and the Earth is later than with compression. Its sentence does not wait for the bytes.
if (
  none.worstPointsMs < 2 * paintPointsLimit ||
  none.worstEarthMs <= gzip.worstEarthMs ||
  paint.cases.some((one) => one.compression === 'none' && !one.throttled)
) {
  throw new Error(
    'Without compression the points are not far outside their limit, the Earth is not later than with gzip, or an unthrottled case was measured: the README words it otherwise, and its words must change.',
  );
}
figure(
  PAINT,
  `misses the points' limit by far as well (${count(none.worstPointsMs)} ms against ${count(paintPointsLimit)}), and the Earth is later still (${count(none.worstEarthMs)} ms); the unthrottled case was not measured without compression`,
);
const curtainLoads = paint.cases.flatMap((one) => one.runs);
figure(
  PAINT,
  `the curtain was up in ${String(curtainLoads.filter((run) => run.curtainShown).length)} of its ${String(curtainLoads.length)} loads`,
);
figure(PAINT, `Measured locally on ${day(paint.measured_utc)} in Chrome`);
figure(
  PAINT,
  `${String(paint.throttle.megabitsPerSecond)} megabits a second with ${String(paint.throttle.delayMs)} ms of delay`,
);
figure(
  PAINT,
  `${count(gzip.bytesBeforePoints)} bytes with gzip, ${count(brotli.bytesBeforePoints)} with brotli, ${count(none.bytesBeforePoints)} uncompressed`,
);

// ---- first paint on the published site
// `live.json` is the measurement the tool wrote last. A measurement kept from before it is a copy
// of the tool's two files under its day; it is stated with its own verdict, as an earlier one.
const live = json(LIVE);
const earlier = json(LIVE_EARLIER);
if (earlier.measured_utc >= live.measured_utc) {
  throw new Error(`${LIVE_EARLIER} is not earlier than ${LIVE}`);
}
const earthLimit = live.limits.throttled.earthMs;
const pointsLimit = live.limits.throttled.pointsMs;
const fastLimit = live.limits.unthrottled.pointsMs;
for (const one of [live, earlier]) {
  if (
    one.throttle.megabitsPerSecond !== paint.throttle.megabitsPerSecond ||
    one.throttle.delayMs !== paint.throttle.delayMs
  ) {
    throw new Error('A published and the local first paint were not throttled alike.');
  }
  if (
    one.limits.throttled.earthMs !== paintEarthLimit ||
    one.limits.throttled.pointsMs !== paintPointsLimit ||
    one.limits.unthrottled.pointsMs !== openLimit
  ) {
    throw new Error('A published and the local first paint were not judged by the same limits.');
  }
}
figure(LIVE, 'Every one was measured with the same throttle');
const liveCase = (record, throttled) => record.cases.find((one) => one.throttled === throttled);
const sorted = (values) => [...values].sort((a, b) => a - b);
const listed = (values) =>
  `${values
    .slice(0, -1)
    .map((ms) => count(ms))
    .join(', ')} and ${count(values.at(-1))}`;
const loadsWithCurtain = (record) => {
  const loads = record.cases.flatMap((one) => one.runs);
  return `${String(loads.filter((run) => run.curtainShown).length)} of its ${String(loads.length)} loads`;
};
const inOrOut = (ms, limit) =>
  ms > limit ? `outside by ${count(ms - limit)} ms` : `inside by ${count(limit - ms)} ms`;
// A case is judged by its slowest run, and a miss is written as a miss.
const publishedFigures = (source, record) => {
  const slow = liveCase(record, true);
  const fast = liveCase(record, false);
  const on = day(record.measured_utc);
  // The table of measures.
  figure(
    source,
    `On ${on}: the sentence readable at ${count(slow.worstSentenceMs)} ms and the Earth fully shown at ${count(slow.worstEarthMs)} ms, ${sharedVerdict(slow)}; the points seen moving at ${count(slow.worstPointsMs)} ms, ${byHowMuch(slow.worstPointsMs, pointsLimit)}`,
  );
  // The numbers in full.
  figure(
    source,
    `On ${on}, at the slowest of three runs: the sentence readable at ${count(slow.worstSentenceMs)} ms against ${count(earthLimit)}, ${byHowMuch(slow.worstSentenceMs, earthLimit)}; the Earth fully shown at ${count(slow.worstEarthMs)} ms, ${byHowMuch(slow.worstEarthMs, earthLimit)}; the points seen moving at ${count(slow.worstPointsMs)} ms against ${count(pointsLimit)}: ${byHowMuch(slow.worstPointsMs, pointsLimit)}`,
  );
  figure(source, `The curtain was up in ${loadsWithCurtain(record)}`);
  // The limits: each part against its limit, by how much.
  figure(
    source,
    `On ${on} the sentence is ${inOrOut(slow.worstSentenceMs, earthLimit)}, the Earth ${inOrOut(slow.worstEarthMs, earthLimit)}, the points ${inOrOut(slow.worstPointsMs, pointsLimit)} and the unthrottled case ${inOrOut(fast.worstPointsMs, fastLimit)}`,
  );
  return { slow, fast };
};

// The last measurement.
const { slow, fast } = publishedFigures(LIVE, live);
figure(
  LIVE,
  `${count(fast.worstPointsMs)} ms on an unthrottled connection to the published site, against ${count(fastLimit)}: ${byHowMuch(fast.worstPointsMs, fastLimit)}`,
);
if (fast.worstPointsLiveMs < fast.worstPointsMs) {
  figure(LIVE, `the page there had drawn the points by ${count(fast.worstPointsLiveMs)} ms`);
}
figure(
  LIVE,
  `on ${day(live.measured_utc)} the Earth's three runs were ${listed(sorted(slow.runs.map((run) => run.earthMs)))} ms against ${count(earthLimit)}, and the points are ${inOrOut(slow.worstPointsMs, pointsLimit)}`,
);

// The measurement kept from before it.
const { slow: slowBefore, fast: fastBefore } = publishedFigures(LIVE_EARLIER, earlier);
const outsideRuns = (runs, limit) => runs.filter((ms) => ms > limit).length;
const slowPointsBefore = sorted(slowBefore.runs.map((run) => run.pointsMs));
const fastPointsBefore = sorted(fastBefore.runs.map((run) => run.pointsMs));
figure(
  LIVE_EARLIER,
  `its three runs were ${listed(slowPointsBefore)} ms, ${String(outsideRuns(slowPointsBefore, pointsLimit))} of them outside`,
);
figure(
  LIVE_EARLIER,
  `Unthrottled that day the points were seen at ${count(fastBefore.worstPointsMs)} ms at the slowest run, against ${count(fastLimit)}: ${byHowMuch(fastBefore.worstPointsMs, fastLimit)}; its three runs were ${listed(fastPointsBefore)} ms, ${String(outsideRuns(fastPointsBefore, fastLimit))} of them outside`,
);
figure(
  LIVE_EARLIER,
  `on ${day(earlier.measured_utc)} the points were ${inOrOut(slowBefore.worstPointsMs, pointsLimit)}`,
);
// The load in which no curtain was up: when its first content was painted.
const bare = earlier.cases.flatMap((one) => one.runs).filter((run) => !run.curtainShown);
if (bare.length !== 1) {
  throw new Error(
    `${LIVE_EARLIER} has ${String(bare.length)} loads without the curtain: the README words it as one, and its words must change.`,
  );
}
figure(LIVE_EARLIER, `first contentful paint at ${count(bare[0].firstContentfulPaintMs)} ms`);
const BOTH = `${LIVE}, ${LIVE_EARLIER}`;
figure(
  BOTH,
  `The two differ by ${count(Math.abs(slowBefore.worstPointsMs - slow.worstPointsMs))} ms in the points at the slowest run`,
);
figure(
  BOTH,
  `taken on ${day(earlier.measured_utc).replace(/ \w+ \d{4}$/, '')} and ${day(live.measured_utc)}`,
);

if (
  slowBefore.compression !== slow.compression ||
  slowBefore.bytesBeforePoints !== slow.bytesBeforePoints
) {
  throw new Error(
    'The two published measurements differ in what the host sent before the points: the README states one figure for both.',
  );
}
const liveEncoding = slow.compression.replace("the host's own: ", '');
// The encoding was recorded for the element file only, and is stated of that file only.
figure(
  LIVE,
  `the published host sends ${count(slow.bytesBeforePoints)} bytes; it answered with ${liveEncoding} for the element file, the only file whose encoding was recorded`,
);
figure(LIVE, `whose host answered with ${liveEncoding} for the element file`);
// Both measurements watched the page and its workers for requests to another host.
for (const one of [live, earlier]) {
  if (
    one.other_hosts_watched_for === undefined ||
    one.asked_elsewhere_and_not_reached.join(', ') !== 'celestrak.org'
  ) {
    throw new Error(
      'A published measurement did not watch the workers, or saw another host than celestrak.org asked for: the README words it otherwise.',
    );
  }
}
figure(BOTH, 'in both celestrak.org was asked for and not reached');

// ---- the tests can fail
const proved = json(PROVED);
figure(PROVED, `${String(proved.results.length)} rules, each broken once with a test failing`);
figure(RULES, `${String(json(RULES).length)} rules are listed`);

const readme = text('README.md').replace(/\r\n/g, '\n');
let missing = 0;
for (const { source, phrase } of figures) {
  const there = readme.includes(phrase);
  if (!there) missing += 1;
  console.log(`${there ? 'ok    ' : 'FAILED'} readme-figures: "${phrase}" (${source})`);
}
if (missing > 0) {
  console.error(
    `${String(missing)} of ${String(figures.length)} figures are not in README.md as their sources give them`,
  );
  process.exit(1);
}
console.log(`ok    README.md states ${String(figures.length)} figures as their sources give them`);
