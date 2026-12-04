// Shows that the tests guarding a rule can fail.
//
//   node tools/prove-tests-fail.mjs                 every rule; writes the evidence
//   node tools/prove-tests-fail.mjs --part station  the rules of one part; writes nothing
//
// tools/rule-breaks.json is the one list of rules, for the whole repository:
// each entry names a rule, the file that states it, one small edit that
// breaks it, and the test command that must notice. For each entry this
// script makes the edit, runs the command and requires it to fail, and puts
// the file back byte for byte. When every entry is done it runs each command
// once more on the restored files and requires it to pass.
//
// It writes evidence/tests-can-fail/report.json and report.md. A test that
// still passes while its rule is broken guards nothing; that is reported and
// the script exits with status 1.
//
// While it runs, source files are broken for a few seconds each. Run nothing
// else in the repository at the same time.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMAND = 'node tools/prove-tests-fail.mjs';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFolder = join(root, 'evidence', 'tests-can-fail');
const all = JSON.parse(readFileSync(join(root, 'tools', 'rule-breaks.json'), 'utf8'));

const partAt = process.argv.indexOf('--part');
const onlyPart = partAt === -1 ? null : process.argv[partAt + 1];
const breaks = onlyPart === null ? all : all.filter((item) => item.part === onlyPart);
if (breaks.length === 0) {
  console.error(`no rule of part "${String(onlyPart)}" in tools/rule-breaks.json`);
  process.exit(1);
}

// Terminal colour sequences, which test runners add to their output.
const COLOUR_CODES = new RegExp(String.fromCharCode(27) + '\\[[0-9;]*m', 'g');
// A line that names a failing test, in the output of pytest, Vitest or Playwright.
const FAILING_LINE = /^(FAILED|ERROR) |^\s*(×|✘)\s|^\s+\d+\) \S.* › /;

const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

/** Runs a test command. Returns its exit status and the lines that name failing tests. */
function run(command) {
  try {
    execSync(command, {
      cwd: root,
      stdio: 'pipe',
      encoding: 'utf8',
      maxBuffer: 1 << 26,
      env: { ...process.env, NO_COLOR: '1' },
    });
    return { status: 0, failing: [], failingCount: 0 };
  } catch (error) {
    const failing = `${error.stdout ?? ''}${error.stderr ?? ''}`
      .replace(COLOUR_CODES, '')
      .split(/\r?\n/)
      .filter((line) => FAILING_LINE.test(line))
      .map((line) =>
        line
          .trim()
          // Without the time a test took and without what follows the test's name,
          // so that two runs write the same lines.
          .replace(/\s+\d+(\.\d+)?m?s$/, '')
          .replace(/^(FAILED|ERROR) (\S+).*$/, '$1 $2')
          .replace(/^[×✘]\s+/, '')
          // The rule a browser test runner draws after a test's name.
          .replace(/\s*─+$/, ''),
      );
    const unique = [...new Set(failing)];
    return { status: error.status ?? 1, failing: unique.slice(0, 6), failingCount: unique.length };
  }
}

const results = [];
for (const item of breaks) {
  const path = join(root, item.file);
  const original = readFileSync(path);
  const text = original.toString('utf8');
  if (text.split(item.find).length !== 2) {
    throw new Error(`${item.id}: the text to break must occur exactly once in ${item.file}`);
  }
  let broken;
  try {
    writeFileSync(path, text.replace(item.find, item.replace));
    broken = run(item.command);
  } finally {
    writeFileSync(path, original);
  }
  const restored = sha256(readFileSync(path)) === sha256(original);
  const failed = broken.status !== 0 && broken.failingCount > 0;
  results.push({
    id: item.id,
    part: item.part,
    rule: item.rule,
    file: item.file,
    find: item.find,
    replace: item.replace,
    ...(item.what_the_break_does ? { what_the_break_does: item.what_the_break_does } : {}),
    command: item.command,
    exit_status_while_broken: broken.status,
    tests_failing_while_broken: broken.failingCount,
    first_failing_tests: broken.failing,
    source_restored_byte_for_byte: restored,
    proved: failed && restored,
  });
  console.log(`${failed && restored ? 'ok  ' : 'FAIL'}  ${item.id}`);
}

// Every source file is back as it was: each command must pass now.
const after = [...new Set(breaks.map((item) => item.command))].map((command) => {
  const status = run(command).status;
  console.log(`${status === 0 ? 'ok  ' : 'FAIL'}  after restoring: ${command}`);
  return { command, exit_status: status };
});
const restoredPass = after.every((entry) => entry.exit_status === 0);
for (const result of results) {
  const passesAgain = after.find((entry) => entry.command === result.command)?.exit_status === 0;
  result.proved = result.proved && passesAgain;
}
const proved = results.filter((result) => result.proved).length;
const allProved = proved === results.length && restoredPass;
console.log(`${proved} of ${results.length} rules proved`);

if (onlyPart !== null) {
  console.log('one part only: no evidence written');
  process.exit(allProved ? 0 : 1);
}

const record = {
  command: COMMAND,
  what: 'For each rule: one edit that breaks it, the test command run and required to fail, the file put back byte for byte. Then each command run once more on the restored files and required to pass.',
  run_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  platform: `${process.platform}-${process.arch}`,
  node: process.version,
  rules: results.length,
  proved,
  after_restoring_every_file: after,
  results,
};
mkdirSync(outFolder, { recursive: true });
writeFileSync(join(outFolder, 'report.json'), `${JSON.stringify(record, null, 2)}\n`);

const PART_TITLES = {
  pipeline: 'The data pipeline',
  orbit: 'The orbit code',
  station: 'The space station comparison',
  site: 'The page',
};
const code = (text) => `\`${text.replaceAll('`', "'").replaceAll('\n', ' ')}\``;
const lines = [
  '# The tests can fail',
  '',
  `Written by \`${COMMAND}\` from \`tools/rule-breaks.json\`. Not edited by hand.`,
  '',
  record.what,
  '',
  `- Run: ${record.run_utc}`,
  `- System: ${record.platform}, Node ${record.node}`,
  `- Rules broken: ${results.length}. Tests failed, and passed again after restoring, for ${proved} of them.`,
  `- Result: **${allProved ? 'pass' : 'miss'}**`,
  '',
  '## After restoring every file',
  '',
  '| Command | Exit status |',
  '| --- | --- |',
  ...after.map((entry) => `| ${code(entry.command)} | ${entry.exit_status} |`),
  '',
];
for (const part of [...new Set(results.map((result) => result.part))]) {
  lines.push(`## ${PART_TITLES[part] ?? part}`, '');
  lines.push('| Rule | File | The edit | Tests failing while broken | Proved |');
  lines.push('| --- | --- | --- | --- | --- |');
  for (const result of results.filter((entry) => entry.part === part)) {
    lines.push(
      `| ${result.rule} (\`${result.id}\`) | \`${result.file}\` | ${code(result.find)} became ${code(result.replace)} | ${result.tests_failing_while_broken} | ${result.proved ? 'yes' : 'NO'} |`,
    );
  }
  lines.push('');
}
lines.push(
  'The names of the first failing tests of each rule are in `report.json`. A pipeline rule is run with the test command set to stop at its first failure, so its count is 1 or the number of tests that could not start.',
  '',
);
writeFileSync(join(outFolder, 'report.md'), lines.join('\n'));
console.log('-> evidence/tests-can-fail/report.json, report.md');
process.exit(allProved ? 0 : 1);
