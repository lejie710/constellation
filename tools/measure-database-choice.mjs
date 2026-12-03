/* global window, URL */
// Measures the two candidate database engines for the browser against each
// other and writes evidence/database-choice/report.md and report.json.
//
//   node tools/measure-database-choice.mjs --engines <folder> [--runs 3]
//
// <folder> is a folder outside the repository in which both candidates were
// installed from the npm registry, each at an exact version:
//
//   npm install --save-exact --ignore-scripts sql.js@<version> @duckdb/duckdb-wasm@<version>
//
// What was to be measured was written down before this script existed, for
// each engine: the bytes a visitor is sent for the engine and the catalogue
// (gzip and brotli), the time to open the engine and load every row of
// data/snapshot/catalogue.csv in Chrome, the time of each question in
// pipeline/sql/questions/, the engine's memory, and whether it runs in a
// worker with no request leaving the page's own address and without the
// cross-origin isolation headers a static host cannot be relied on to send.
//
// Both engines are served by this script on 127.0.0.1 exactly as published,
// with no bundling, and with no isolation header. Each run is a new browser
// context with a cold cache. Every time is taken on the page, around the
// message to the worker and its answer, so both engines pay for the round
// trip a page really pays. Memory is the size of the engine's WebAssembly
// memory after the load and the questions, read inside the worker.
import { createServer } from 'node:http';
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { extname, join, resolve, sep } from 'node:path';
import { arch, cpus, release, type } from 'node:os';
import { brotliCompressSync, constants, gzipSync } from 'node:zlib';
import { chromium } from '@playwright/test';

const ROOT = resolve(import.meta.dirname, '..');
const OUT = resolve(ROOT, 'evidence/database-choice');
const args = process.argv.slice(2);
const option = (name, fallback) => {
  const at = args.indexOf(name);
  return at >= 0 && args[at + 1] !== undefined ? args[at + 1] : fallback;
};
const ENGINES = option('--engines', null);
const RUNS = Number(option('--runs', '3')) || 3;
/** Each question is run this many times after its first run; the median is reported beside the first. */
const REPEATS = 9;
/** An engine that has not answered after this many seconds is written down as not having run. */
const LIMIT_S = Number(option('--limit', '120')) || 120;
if (ENGINES === null || !existsSync(join(ENGINES, 'node_modules'))) {
  console.error('Give the folder in which both engines were installed: --engines <folder>');
  process.exit(2);
}
const MODULES = resolve(ENGINES, 'node_modules');

const TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.csv': 'text/csv; charset=utf-8',
  '.wasm': 'application/wasm',
};

/** Reads every exported or imported WebAssembly memory of the worker it is loaded in. */
const CAPTURE = `
self.__memories = [];
(() => {
  const note = (value) => {
    if (value instanceof WebAssembly.Memory && !self.__memories.includes(value)) self.__memories.push(value);
  };
  const look = (instance, imports) => {
    if (instance && instance.exports) for (const value of Object.values(instance.exports)) note(value);
    if (imports) for (const part of Object.values(imports)) for (const value of Object.values(part)) note(value);
  };
  for (const name of ['instantiate', 'instantiateStreaming']) {
    const original = WebAssembly[name];
    WebAssembly[name] = async function (source, imports) {
      const result = await original.call(WebAssembly, source, imports);
      look(result.instance || result, imports);
      return result;
    };
  }
  const channel = new BroadcastChannel('memory');
  channel.onmessage = () => {
    channel.postMessage({ bytes: self.__memories.reduce((sum, memory) => sum + memory.buffer.byteLength, 0) });
  };
})();
`;

const SQLJS_WORKER = `
importScripts('/capture.js');
importScripts('/m/sql.js/dist/sql-wasm.js');
let db = null;
const fields = (line) => {
  if (line.indexOf('"') < 0) return line.split(',');
  const out = []; let cur = ''; let quoted = false;
  for (let k = 0; k < line.length; k++) {
    const ch = line[k];
    if (quoted) { if (ch === '"') { if (line[k + 1] === '"') { cur += '"'; k++; } else quoted = false; } else cur += ch; }
    else if (ch === '"') quoted = true;
    else if (ch === ',') { out.push(cur); cur = ''; } else cur += ch;
  }
  out.push(cur);
  return out;
};
self.onmessage = async (event) => {
  const m = event.data;
  try {
    if (m.type === 'open') {
      const SQL = await initSqlJs({ locateFile: (file) => '/m/sql.js/dist/' + file });
      db = new SQL.Database();
      db.run(m.schema);
      postMessage({ id: m.id, version: db.exec('SELECT sqlite_version()')[0].values[0][0] });
    } else if (m.type === 'load') {
      const text = await (await fetch('/catalogue.csv')).text();
      const lines = text.split('\\n');
      const columns = lines[0].split(',').length;
      db.run('BEGIN');
      const insert = db.prepare('INSERT INTO catalogue (' + lines[0] + ') VALUES (' + new Array(columns).fill('?').join(',') + ')');
      let rows = 0;
      for (let k = 1; k < lines.length; k++) { if (lines[k] === '') continue; insert.run(fields(lines[k])); rows++; }
      insert.free();
      db.run('COMMIT');
      db.run(m.reset);
      postMessage({ id: m.id, rows });
    } else if (m.type === 'query') {
      const result = db.exec(m.sql)[0] || { columns: [], values: [] };
      postMessage({ id: m.id, columns: result.columns, rows: result.values });
    }
  } catch (error) {
    postMessage({ id: m.id, error: String(error && error.message ? error.message : error) });
  }
};
`;

// This engine does not start with the memory-reading hook in place (its loader fails while
// linking), so its worker is loaded as published and its memory is asked of the engine itself.
const DUCKDB_WORKER = `
importScripts('/m/@duckdb/duckdb-wasm/dist/duckdb-browser-eh.worker.js');
`;

const PAGE = `<!doctype html><meta charset="utf-8"><title>database choice</title>
<script type="importmap">{"imports":{
"apache-arrow":"/m/apache-arrow/Arrow.dom.mjs",
"flatbuffers":"/m/flatbuffers/mjs/flatbuffers.js",
"tslib":"/m/tslib/tslib.es6.mjs",
"duckdb":"/m/@duckdb/duckdb-wasm/dist/duckdb-browser.mjs"}}</script>
<script type="module">
const memory = () => new Promise((done) => {
  const channel = new BroadcastChannel('memory');
  channel.onmessage = (event) => { channel.close(); done(event.data.bytes); };
  channel.postMessage('read');
  setTimeout(() => done(null), 3000);
});
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const plain = (value) => (typeof value === 'bigint' ? Number(value) : value === null || typeof value === 'number' || typeof value === 'string' ? value : Number(value));

async function sqljs(schema, reset, questions, repeats) {
  const t0 = performance.now();
  const worker = new Worker('/sqljs.worker.js');
  let next = 0; const waiting = new Map();
  worker.onmessage = (event) => { const done = waiting.get(event.data.id); waiting.delete(event.data.id); done(event.data); };
  const ask = (message) => new Promise((done, fail) => {
    const id = ++next;
    waiting.set(id, (answer) => (answer.error ? fail(new Error(answer.error)) : done(answer)));
    worker.postMessage({ ...message, id });
  });
  const opened = await ask({ type: 'open', schema });
  const openMs = performance.now() - t0;
  const t1 = performance.now();
  const loaded = await ask({ type: 'load', reset });
  const loadMs = performance.now() - t1;
  return finish('SQLite ' + opened.version, openMs, loadMs, loaded.rows, questions, repeats, async (sql) => {
    const answer = await ask({ type: 'query', sql });
    return { columns: answer.columns, rows: answer.rows };
  });
}

async function duck(schema, reset, questions, repeats) {
  const t0 = performance.now();
  window.step = 'import the module';
  const duckdb = await import('duckdb');
  window.step = 'start the worker';
  const worker = new Worker('/duckdb.worker.js');
  const db = new duckdb.AsyncDuckDB(new duckdb.VoidLogger(), worker);
  window.step = 'instantiate';
  await db.instantiate(new URL('/m/@duckdb/duckdb-wasm/dist/duckdb-eh.wasm', location.href).href);
  window.step = 'connect and create the tables';
  const connection = await db.connect();
  for (const statement of schema.split(';')) if (statement.replace(/--.*$/gm, '').trim() !== '') await connection.query(statement);
  const version = await db.getVersion();
  const openMs = performance.now() - t0;
  const t1 = performance.now();
  window.step = 'load the catalogue';
  const text = await (await fetch('/catalogue.csv')).text();
  await db.registerFileText('catalogue.csv', text);
  // An empty field must stay empty text, as the schema says: nothing in the file is read as NULL.
  const header = text.slice(0, text.indexOf('\\n'));
  await connection.query('COPY catalogue (' + header + ") FROM 'catalogue.csv' (HEADER, DELIMITER ',', QUOTE '\\"', ESCAPE '\\"', NULLSTR 'never-a-null', AUTO_DETECT false)");
  await connection.query(reset);
  const counted = await connection.query('SELECT count(*) AS n FROM catalogue');
  const rows = plain(counted.toArray()[0].n);
  const loadMs = performance.now() - t1;
  return finish('DuckDB ' + version, openMs, loadMs, rows, questions, repeats, async (sql) => {
    const table = await connection.query(sql);
    const columns = table.schema.fields.map((field) => field.name);
    return { columns, rows: table.toArray().map((row) => columns.map((name) => plain(row[name]))) };
  }, 'SELECT CAST(sum(memory_usage_bytes) AS BIGINT) AS bytes FROM duckdb_memory()');
}

async function finish(engine, openMs, loadMs, rows, questions, repeats, run, ownMemorySql) {
  const answers = [];
  for (const question of questions) {
    window.step = 'question ' + question.id;
    try {
      const t = performance.now();
      const first = await run(question.sql);
      const firstMs = performance.now() - t;
      const times = [];
      for (let k = 0; k < repeats; k++) { const s = performance.now(); await run(question.sql); times.push(performance.now() - s); }
      answers.push({ id: question.id, firstMs, medianMs: median(times), columns: first.columns, rows: first.rows });
    } catch (error) {
      answers.push({ id: question.id, error: String(error && error.message ? error.message : error) });
    }
  }
  let ownBytes = null;
  if (ownMemorySql) {
    try { ownBytes = (await run(ownMemorySql)).rows[0][0]; } catch (error) { ownBytes = null; }
  }
  return { engine, openMs, loadMs, rows, answers, memoryBytes: ownMemorySql ? null : await memory(), ownBytes, isolated: crossOriginIsolated };
}

window.step = 'start';
window.measure = async (which, schema, reset, questions, repeats, limitS) => {
  const limit = new Promise((done) => setTimeout(() => done({ failed: 'no answer within ' + String(limitS) + ' seconds; last step: ' + window.step }), limitS * 1000));
  const work = (async () => {
    try { return await (which === 'sqljs' ? sqljs : duck)(schema, reset, questions, repeats); }
    catch (error) { return { failed: String(error && error.message ? error.message : error) + '; last step: ' + window.step }; }
  })();
  return Promise.race([work, limit]);
};
</script>`;

const compressed = new Map();
function sizes(bytes, key) {
  if (!compressed.has(key)) {
    compressed.set(key, {
      raw: bytes.length,
      gzip: gzipSync(bytes, { level: 9 }).length,
      brotli: brotliCompressSync(bytes, { params: { [constants.BROTLI_PARAM_QUALITY]: 11 } })
        .length,
    });
  }
  return compressed.get(key);
}

const catalogueCsv = await readFile(resolve(ROOT, 'data/snapshot/catalogue.csv'));
const inMemory = new Map([
  ['/', PAGE],
  ['/capture.js', CAPTURE],
  ['/sqljs.worker.js', SQLJS_WORKER],
  ['/duckdb.worker.js', DUCKDB_WORKER],
]);

function serve() {
  const sent = [];
  const server = createServer((request, response) => {
    const path = decodeURIComponent((request.url ?? '/').split('?')[0]);
    const finishWith = (status, typeOf, body) => {
      // No Cross-Origin-Opener-Policy and no Cross-Origin-Embedder-Policy: a static host's plain answer.
      response.writeHead(status, { 'content-type': typeOf, 'cache-control': 'no-store' });
      response.end(body);
    };
    if (inMemory.has(path)) {
      finishWith(200, path === '/' ? TYPES['.html'] : TYPES['.js'], inMemory.get(path));
      return;
    }
    if (path === '/catalogue.csv') {
      sent.push({ path, bytes: catalogueCsv });
      finishWith(200, TYPES['.csv'], catalogueCsv);
      return;
    }
    if (path.startsWith('/m/')) {
      const file = resolve(MODULES, path.slice(3));
      if (!file.startsWith(MODULES + sep)) {
        finishWith(403, 'text/plain', 'outside');
        return;
      }
      readFile(file).then(
        (bytes) => {
          sent.push({ path, bytes });
          finishWith(200, TYPES[extname(file)] ?? 'application/octet-stream', bytes);
        },
        () => {
          finishWith(404, 'text/plain', 'not found');
        },
      );
      return;
    }
    finishWith(404, 'text/plain', 'not found');
  });
  return new Promise((done) => {
    server.listen(0, '127.0.0.1', () => {
      done({ server, sent, origin: `http://127.0.0.1:${String(server.address().port)}` });
    });
  });
}

const schema = await readFile(resolve(ROOT, 'pipeline/sql/schema.sql'), 'utf8');
// Run once after loading: the column that follows the picture starts equal to has_elements.
const reset = await readFile(resolve(ROOT, 'pipeline/sql/drawn/reset.sql'), 'utf8');
const questionFolder = resolve(ROOT, 'pipeline/sql/questions');
const questions = [];
for (const name of (await readdir(questionFolder)).sort()) {
  if (!name.endsWith('.sql')) continue;
  questions.push({
    id: name.slice(0, -4),
    sql: await readFile(join(questionFolder, name), 'utf8'),
  });
}
const expected = new Map(
  JSON.parse(await readFile(resolve(ROOT, 'data/snapshot/answers.json'), 'utf8')).answers.map(
    (answer) => [answer.id, answer],
  ),
);
const version = async (name) =>
  JSON.parse(await readFile(join(MODULES, name, 'package.json'), 'utf8')).version;

const browser = await chromium.launch({ channel: 'chrome', headless: true });
const browserVersion = browser.version();
const median = (values) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)];
const results = {};
const ONLY = option('--only', null);
for (const which of ['sqljs', 'duckdb']) {
  if (ONLY !== null && ONLY !== which) continue;
  const runs = [];
  let requested = [];
  const outside = new Set();
  for (let run = 0; run < RUNS; run++) {
    const { server, sent, origin } = await serve();
    const context = await browser.newContext();
    await context.route('**/*', (route) => {
      const url = new URL(route.request().url());
      if (url.hostname === '127.0.0.1') return route.continue();
      outside.add(url.origin);
      return route.abort();
    });
    const page = await context.newPage();
    page.on('pageerror', (error) => console.log('page error:', error.stack ?? error.message));
    page.on('console', (message) => {
      if (message.type() === 'error') console.log('console:', message.text());
    });
    await page.goto(`${origin}/`);
    const result = await page.evaluate(
      ([engine, schemaText, resetText, list, repeats, limitS]) =>
        window.measure(engine, schemaText, resetText, list, repeats, limitS),
      [which, schema, reset, questions, REPEATS, LIMIT_S],
    );
    runs.push(result);
    requested = sent;
    await context.close();
    await new Promise((done) => server.close(done));
    console.log(
      which,
      'run',
      run + 1,
      result.failed ??
        `${result.engine} open ${result.openMs.toFixed(0)} load ${result.loadMs.toFixed(0)}`,
    );
  }
  const files = new Map();
  for (const { path, bytes } of requested) files.set(path, sizes(bytes, path));
  results[which] = { runs, files: Object.fromEntries(files), outside: [...outside] };
}
await browser.close();

const total = (files, pick) => Object.values(files).reduce((sum, file) => sum + file[pick], 0);
const engineFiles = (files) =>
  Object.fromEntries(Object.entries(files).filter(([path]) => path !== '/catalogue.csv'));
const n = (value) => Math.round(value).toLocaleString('en-US');
const ms = (value) => (value < 10 ? value.toFixed(1) : value.toFixed(0));

function summary(which) {
  const { runs, files, outside } = results[which];
  const good = runs.filter((run) => run.failed === undefined);
  if (good.length === 0) return { which, failed: runs[0].failed, files, outside };
  const last = good[good.length - 1];
  const answers = questions.map((question) => {
    const perRun = good.map((run) => run.answers.find((answer) => answer.id === question.id));
    const one = perRun[perRun.length - 1];
    if (one.error !== undefined) return { id: question.id, error: one.error };
    const want = expected.get(question.id);
    const equal =
      want !== undefined &&
      JSON.stringify(want.columns) === JSON.stringify(one.columns) &&
      JSON.stringify(want.rows) === JSON.stringify(one.rows);
    return {
      id: question.id,
      firstMs: median(perRun.map((answer) => answer.firstMs)),
      medianMs: median(perRun.map((answer) => answer.medianMs)),
      equal,
    };
  });
  return {
    which,
    engine: last.engine,
    openMs: median(good.map((run) => run.openMs)),
    loadMs: median(good.map((run) => run.loadMs)),
    slowestOpenAndLoadMs: Math.max(...good.map((run) => run.openMs + run.loadMs)),
    rows: last.rows,
    memoryBytes: median(good.map((run) => run.memoryBytes ?? 0)),
    ownBytes: last.ownBytes ?? null,
    isolated: last.isolated,
    answers,
    files,
    outside,
    failedRuns: runs.length - good.length,
  };
}

const report = {
  measuredUtc: new Date().toISOString(),
  system: `${type()} ${release()}, ${arch()}, ${String(cpus().length)} logical processors`,
  browser: `Chrome ${browserVersion}, headless`,
  runs: RUNS,
  repeats: REPEATS,
  packages: {
    'sql.js': await version('sql.js'),
    '@duckdb/duckdb-wasm': await version('@duckdb/duckdb-wasm'),
    'apache-arrow': await version('apache-arrow'),
  },
  catalogue: sizes(catalogueCsv, '/catalogue.csv'),
  engines: ['sqljs', 'duckdb'].filter((which) => results[which] !== undefined).map(summary),
};

const lines = [];
lines.push('# The database in the browser: two engines measured');
lines.push('');
lines.push(
  `Written by \`node tools/measure-database-choice.mjs --engines <folder> --runs ${String(RUNS)}\`, where the folder holds both packages installed from the npm registry. Both engines were served on 127.0.0.1 as published, without bundling and without cross-origin isolation headers, and driven from a page through a worker. Each of the ${String(RUNS)} runs for an engine is a new browser context with a cold cache.`,
);
lines.push('');
lines.push(`- Measured: ${report.measuredUtc}`);
lines.push(`- System: ${report.system}`);
lines.push(`- Browser: ${report.browser}`);
lines.push(
  `- Packages: sql.js ${report.packages['sql.js']}; @duckdb/duckdb-wasm ${report.packages['@duckdb/duckdb-wasm']} with apache-arrow ${report.packages['apache-arrow']}, which its browser module imports`,
);
lines.push(
  `- Data: \`data/snapshot/catalogue.csv\`, ${n(report.catalogue.raw)} bytes (${n(report.catalogue.gzip)} gzip level 9, ${n(report.catalogue.brotli)} brotli quality 11), loaded into the tables of \`pipeline/sql/schema.sql\`, then \`pipeline/sql/drawn/reset.sql\``,
);
lines.push(
  `- Questions: the ${String(questions.length)} files of \`pipeline/sql/questions/\`, unchanged, each run once and then ${String(REPEATS)} times more`,
);
lines.push('');
lines.push(
  'What was to be measured was written down before the measurement: bytes sent, time to open and load, time of each question, memory, and whether the engine runs in a worker on a plain static host. No limit was declared; the figures are for choosing between the two.',
);
lines.push('');
lines.push('## Bytes a visitor is sent');
lines.push('');
lines.push(
  '| Engine | Files asked for | Engine, raw | Engine, gzip 9 | Engine, brotli 11 | Engine and catalogue, gzip 9 | Engine and catalogue, brotli 11 |',
);
lines.push('|---|---|---|---|---|---|---|');
for (const engine of report.engines) {
  const own = engineFiles(engine.files);
  lines.push(
    `| ${engine.engine ?? engine.which} | ${String(Object.keys(own).length)} | ${n(total(own, 'raw'))} | ${n(total(own, 'gzip'))} | ${n(total(own, 'brotli'))} | ${n(total(own, 'gzip') + report.catalogue.gzip)} | ${n(total(own, 'brotli') + report.catalogue.brotli)} |`,
  );
}
lines.push('');
lines.push(
  "The engine's files are every file the page and its worker asked for other than the catalogue, as published. The largest of each:",
);
lines.push('');
for (const engine of report.engines) {
  const largest = Object.entries(engineFiles(engine.files))
    .sort((a, b) => b[1].raw - a[1].raw)
    .slice(0, 3);
  lines.push(
    `- ${engine.engine ?? engine.which}: ${largest.map(([path, size]) => `\`${path.replace('/m/', '')}\` ${n(size.raw)} bytes (${n(size.brotli)} brotli)`).join('; ')}`,
  );
}
lines.push('');
lines.push('## Time to open and load');
lines.push('');
lines.push(
  '| Engine | Open the engine, median ms | Load the catalogue, median ms | Open and load, slowest run ms | Rows loaded | WebAssembly memory afterwards, bytes |',
);
lines.push('|---|---|---|---|---|---|');
for (const engine of report.engines) {
  if (engine.failed !== undefined) {
    lines.push(`| ${engine.which} | did not run | | | | |`);
    continue;
  }
  lines.push(
    `| ${engine.engine} | ${ms(engine.openMs)} | ${ms(engine.loadMs)} | ${ms(engine.slowestOpenAndLoadMs)} | ${n(engine.rows)} | ${engine.memoryBytes > 0 ? n(engine.memoryBytes) : engine.ownBytes !== null ? `not read; the engine reports ${n(engine.ownBytes)} for its own buffers` : 'not read'} |`,
  );
}
lines.push('');
lines.push(
  '"Open" is from creating the worker to the empty tables being there, and includes fetching and compiling the engine from 127.0.0.1. "Load" is fetching the catalogue and filling the table. Memory is the size of the WebAssembly memory the engine holds in its worker after the load and the questions; it leaves out the worker\'s own script heap. The second engine did not start with the hook that reads that size in place, so for it the figure is what the engine reports of its own buffers (`duckdb_memory()`), which is less than the memory it holds.',
);
lines.push('');
lines.push('## Time of each question');
lines.push('');
lines.push(
  '| Question | ' +
    report.engines
      .map(
        (engine) =>
          `${engine.engine ?? engine.which}: first run, ms | later runs, median ms | equals \`answers.json\``,
      )
      .join(' | ') +
    ' |',
);
lines.push('|---|' + report.engines.map(() => '---|---|---|').join(''));
for (const question of questions) {
  const cells = report.engines.map((engine) => {
    const answer = engine.answers?.find((one) => one.id === question.id);
    if (answer === undefined) return 'did not run | | ';
    if (answer.error !== undefined)
      return `failed: ${answer.error.split('\n')[0].replaceAll('|', '/')} | | no`;
    return `${ms(answer.firstMs)} | ${ms(answer.medianMs)} | ${answer.equal ? 'yes' : 'NO'}`;
  });
  lines.push(`| \`${question.id}\` | ${cells.join(' | ')} |`);
}
lines.push('');
lines.push(
  'Times are taken on the page, from sending the question to the worker to having its rows.',
);
lines.push('');
lines.push('## On a plain static host');
lines.push('');
lines.push(
  '| Engine | Ran in a worker | Page was cross-origin isolated | Requests to another address |',
);
lines.push('|---|---|---|---|');
for (const engine of report.engines) {
  lines.push(
    `| ${engine.engine ?? engine.which} | ${engine.failed === undefined ? 'yes' : `no: ${engine.failed.split('\n')[0]}`} | ${engine.isolated === undefined ? 'not known' : engine.isolated ? 'yes' : 'no'} | ${engine.outside.length === 0 ? 'none' : `attempted and blocked: ${engine.outside.join(', ')}`} |`,
  );
}
lines.push('');
lines.push(
  'Not measured here: a phone, a slow connection, a second machine, another browser, and either engine after bundling.',
);
lines.push('');

await mkdir(OUT, { recursive: true });
await writeFile(resolve(OUT, 'report.md'), lines.join('\n'));
await writeFile(resolve(OUT, 'report.json'), `${JSON.stringify(report, null, 1)}\n`);
console.log(`wrote ${OUT}`);
