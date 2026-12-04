// Shows that the repository stands alone: a copy holding only the files git
// would hold can install from the lockfiles and pass every check.
//
//   node tools/clean-copy-check.mjs
//
// Copies every file that is tracked or would be added (not ignored) to a new
// folder outside the repository, with no node_modules, no .venv and no build
// output; runs the install, the repeatability measure of the pipeline and
// the checks there; writes evidence/clean-copy/report.json; deletes the copy.
//
// The repeatability measure is run in the copy because it is declared as
// "shown again in a fresh clone": the report holds the SHA-256 of every
// snapshot file the copy built and whether each equals the one in this
// repository's data/snapshot.
//
// Limit: the files are copied from the working folder, not checked out by
// git, so this run does not exercise the line-ending rules of .gitattributes.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'evidence', 'clean-copy', 'report.json');

const COMMANDS = ['npm ci', 'npm run setup:python', 'npm run pipeline:repeat', 'npm run check'];

const files = execSync('git ls-files --cached --others --exclude-standard', {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 1 << 26,
})
  .split('\n')
  .filter((name) => name !== '');

const copy = mkdtempSync(join(tmpdir(), 'clean-copy-'));
const results = [];
let versions = {};
let passed = true;
try {
  let bytes = 0;
  for (const name of files) {
    const target = join(copy, name);
    mkdirSync(dirname(target), { recursive: true });
    cpSync(join(root, name), target);
    bytes += readFileSync(target).length;
  }
  console.log(`copied ${files.length} files, ${bytes} bytes`);

  const clean = (text) =>
    text
      .replace(new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g'), '')
      .split(copy.replaceAll('\\', '\\\\'))
      .join('<copy>')
      .split(copy)
      .join('<copy>')
      .split(copy.replaceAll('\\', '/'))
      .join('<copy>')
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line !== '');

  for (const command of COMMANDS) {
    const started = Date.now();
    let status = 0;
    let output = '';
    try {
      output = execSync(`${command} 2>&1`, { cwd: copy, encoding: 'utf8', maxBuffer: 1 << 26 });
    } catch (error) {
      status = error.status ?? 1;
      output = `${error.stdout ?? ''}${error.stderr ?? ''}`;
    }
    const lines = clean(output);
    results.push({
      command,
      exit_status: status,
      seconds: Math.round((Date.now() - started) / 100) / 10,
      last_lines: lines.slice(-12),
    });
    console.log(`${status === 0 ? 'ok  ' : 'FAIL'}  ${command}`);
    if (status !== 0) {
      passed = false;
      break;
    }
  }

  // What the repeatability measure found in the copy, against this repository's snapshot.
  let repeatability = null;
  try {
    const found = JSON.parse(
      readFileSync(join(copy, 'evidence', 'pipeline', 'repeatability.json'), 'utf8'),
    );
    const here = (name) =>
      createHash('sha256')
        .update(readFileSync(join(root, 'data', 'snapshot', name)))
        .digest('hex');
    repeatability = {
      command: found.command,
      result: found.result,
      system: found.system,
      python: found.python,
      sqlite: found.sqlite,
      files_compared: found.files_compared,
      differences_between_runs: found.differences_between_runs,
      differences_from_data_snapshot_of_the_copy: found.differences_from_data_snapshot,
      files: found.files.map((file) => ({
        file: file.file,
        sha256_built_in_the_copy: file.run_1_sha256,
        same_in_the_second_run: file.runs_identical,
        same_as_data_snapshot_of_this_repository: file.run_1_sha256 === here(file.file),
      })),
    };
    if (
      found.result !== 'pass' ||
      !repeatability.files.every((file) => file.same_as_data_snapshot_of_this_repository)
    ) {
      passed = false;
    }
  } catch {
    passed = false;
  }

  const version = (command) => {
    try {
      return execSync(command, { cwd: copy, encoding: 'utf8' }).trim().split(/\r?\n/).pop();
    } catch {
      return 'not available';
    }
  };
  const installed = (name) =>
    JSON.parse(readFileSync(join(copy, 'node_modules', name, 'package.json'), 'utf8')).version;
  if (passed) {
    versions = {
      node: process.version,
      npm: version('npm --version'),
      python: version('node tools/py.mjs --version'),
      pytest: version('node tools/py.mjs -m pytest --version'),
      playwright: installed('@playwright/test'),
      typescript: installed('typescript'),
      vite: installed('vite'),
      vitest: installed('vitest'),
      eslint: installed('eslint'),
      prettier: installed('prettier'),
      three: installed('three'),
      'satellite.js': installed('satellite.js'),
    };
  }

  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(
    out,
    JSON.stringify(
      {
        command: 'node tools/clean-copy-check.mjs',
        run_utc: new Date().toISOString(),
        platform: `${process.platform}-${process.arch}`,
        copied: {
          files: files.length,
          bytes,
          without: ['node_modules', '.venv', 'dist', 'build', '.git'],
          lockfile_sha256: createHash('sha256')
            .update(readFileSync(join(root, 'package-lock.json')))
            .digest('hex'),
        },
        limit:
          'Files were copied from the working folder, not checked out by git; the line-ending rules of .gitattributes were not exercised.',
        passed,
        versions,
        repeatability_in_the_copy: repeatability,
        results,
      },
      null,
      2,
    ) + '\n',
  );
} finally {
  rmSync(copy, { recursive: true, force: true, maxRetries: 5, retryDelay: 500 });
}
console.log(`copy deleted -> evidence/clean-copy/report.json`);
process.exit(passed ? 0 : 1);
