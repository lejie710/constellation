// Searches the repository for wording that must not be in it.
//
//   node tools/wording-check.mjs --words <path of the word list>
//
// What may be in this repository is what was made and why. What may not be
// is listed in docs/conventions.md, section 1, as categories. The words
// themselves are not kept here: they are in a word list outside the
// repository, given with --words. This script reads that list, searches
// every file git would hold, and writes evidence/repository/wording-check.md
// and wording-check.json: the categories, how many patterns each has, the
// SHA-256 of the list, the files searched, and the place of every match as
// file and line. It never writes a word of the list or the text of a
// matching line, so the evidence can be kept without carrying what it
// searched for.
//
// The word list is JSON:
//
//   { "categories": [ { "id": "...", "patterns": [ PATTERN, ... ] }, ... ] }
//
// A PATTERN is { "parts": ["wo", "rd"], "match": "word" | "text", "case": true | false }
// or { "regex_parts": ["...", "..."], "case": true | false }. The parts are
// joined before use, so the list can be written without a whole word on any
// line. "word" matches between word boundaries, "text" anywhere. Every id of
// CATEGORIES below must be in the list, and no other.
//
// Files that are a publisher's own, kept byte for byte, are not searched:
// their text is the publisher's, and object names in them are data. They
// are counted and named by folder in the evidence.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const COMMAND = 'node tools/wording-check.mjs --words <word list kept outside the repository>';
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const outFolder = join(root, 'evidence', 'repository');

/** What is searched for, described without the words. */
const CATEGORIES = [
  {
    id: 'assistance',
    what: 'Names of machine-assistance tools, their models and their makers, and wording that says such a tool took part in the work',
  },
  {
    id: 'employer',
    what: "Names of the owner's employer, its products and programmes, and of any client",
  },
  {
    id: 'other_repository',
    what: 'Any other repository or planning document of the project, by name or by description',
  },
  {
    id: 'drafts',
    what: 'The design drafts made before the build, by name or by version',
  },
  {
    id: 'how_the_work_was_done',
    what: 'Wording about how or when the work was organised, reviewed or handed over, as opposed to what was made',
  },
  {
    id: 'machine_and_person',
    what: 'Account names, paths of a particular machine, and addresses for electronic mail',
  },
];

/** Publisher's files, kept byte for byte. Each is a path prefix, or a whole path. */
const NOT_SEARCHED = [
  { path: 'data/raw/celestrak/', why: "the publisher's data and documentation pages" },
  { path: 'data/raw/nasa/', why: "the publisher's imagery" },
  { path: 'data/raw/naturalearth/', why: "the publisher's map data" },
  { path: 'data/snapshot/elements.csv', why: "lines of the publisher's files, unchanged" },
  {
    path: 'data/snapshot/elements.columns.txt',
    why: "the same lines of the publisher's files, column by column",
  },
  { path: 'data/snapshot/catalogue.csv', why: "the publisher's catalogue with derived columns" },
  { path: 'verification/sgp4/reference/SGP4-VER.TLE', why: 'published test data' },
  { path: 'verification/sgp4/reference/tforverf.out', why: 'published test data' },
  { path: 'verification/station/runs/', why: "the publishers' files of each comparison run" },
  { path: 'verification/station/fixtures/', why: "a publisher's file and its headers" },
  { path: 'verification/station/reference/erfa_nut80.c', why: "a library's source file" },
  { path: 'package-lock.json', why: 'written by the package manager from the registry' },
  { path: 'evidence/downloads/', why: 'lists of third-party packages and their addresses' },
];

/**
 * Matches that were read and are kept, each with its reason. A
 * match is accepted only in the named file, in the named category, and on a
 * line that still holds the text given: a new match elsewhere is not covered.
 * Every accepted match is listed in the evidence.
 */
const ACCEPTED = [
  {
    file: 'verification/station/oem.verify.ts',
    category: 'employer',
    line_holds: '|       EVENT        |       TIG        |',
    why: "A column heading in a test's copy of the layout of a publisher's table, where two letters stand for a height. It names nobody",
  },
  {
    file: 'src/core/foot-words.ts',
    category: 'assistance',
    line_holds: 'There is no text box and no',
    why: 'The sentence the foot shows about the questions. It says what the page is not: every answer is fixed SQL. It names no tool and says nothing of how the page was made',
  },
  {
    file: 'src/core/foot-words.test.ts',
    category: 'assistance',
    line_holds: 'There is no text box and no',
    why: 'The test of that sentence, holding the same words',
  },
];

const wordsAt = process.argv.indexOf('--words');
const wordsPath = wordsAt === -1 ? undefined : process.argv[wordsAt + 1];
if (wordsPath === undefined) {
  console.error('usage: node tools/wording-check.mjs --words <path of the word list>');
  process.exit(2);
}
const wordsBytes = readFileSync(resolve(wordsPath));
const wordList = JSON.parse(wordsBytes.toString('utf8'));

const escapeForRegex = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** The search expression of one pattern of the list. */
function expressionOf(pattern) {
  const flags = pattern.case === true ? 'g' : 'gi';
  if (Array.isArray(pattern.regex_parts)) return new RegExp(pattern.regex_parts.join(''), flags);
  const text = escapeForRegex(pattern.parts.join(''));
  // A boundary that also holds beside an underscore or a digit is too weak for
  // short words: a word here is bounded by anything that is not a letter.
  return new RegExp(pattern.match === 'word' ? `(?<![A-Za-z])${text}(?![A-Za-z])` : text, flags);
}

const listed = new Map(wordList.categories.map((category) => [category.id, category.patterns]));
for (const category of CATEGORIES) {
  if (!listed.has(category.id) || listed.get(category.id).length === 0) {
    console.error(`the word list has no pattern for the category "${category.id}"`);
    process.exit(2);
  }
}
for (const id of listed.keys()) {
  if (!CATEGORIES.some((category) => category.id === id)) {
    console.error(`the word list has a category this script does not describe: "${id}"`);
    process.exit(2);
  }
}
const searches = CATEGORIES.map((category) => ({
  ...category,
  expressions: listed.get(category.id).map(expressionOf),
}));

const files = execSync('git ls-files --cached --others --exclude-standard', {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 1 << 26,
})
  .split('\n')
  // A file removed from the folder and not yet from git's index is still listed: it is not a
  // file git would hold after the next commit, and there is nothing of it to search.
  .filter((name) => name !== '' && existsSync(join(root, name)));

const notSearched = new Map(NOT_SEARCHED.map((entry) => [entry.path, 0]));
const binary = [];
const matches = [];
const acceptedMatches = [];
let searched = 0;
for (const name of files) {
  // The path itself is searched for every file, whoever its content belongs to.
  for (const search of searches) {
    const inPath = search.expressions.some((expression) => {
      expression.lastIndex = 0;
      return expression.test(name);
    });
    if (inPath) matches.push({ category: search.id, file: name, line: 0 });
  }
  const excluded = NOT_SEARCHED.find((entry) => name === entry.path || name.startsWith(entry.path));
  if (excluded !== undefined) {
    notSearched.set(excluded.path, notSearched.get(excluded.path) + 1);
    continue;
  }
  const bytes = readFileSync(join(root, name));
  if (bytes.includes(0)) {
    binary.push(name);
    continue;
  }
  searched += 1;
  const lines = bytes.toString('utf8').split(/\r?\n/);
  lines.forEach((line, index) => {
    for (const search of searches) {
      const found = search.expressions.some((expression) => {
        expression.lastIndex = 0;
        return expression.test(line);
      });
      if (!found) continue;
      const accepted = ACCEPTED.find(
        (entry) =>
          entry.file === name && entry.category === search.id && line.includes(entry.line_holds),
      );
      if (accepted === undefined)
        matches.push({ category: search.id, file: name, line: index + 1 });
      else
        acceptedMatches.push({
          category: search.id,
          file: name,
          line: index + 1,
          why: accepted.why,
        });
    }
  });
}

const record = {
  command: COMMAND,
  run_utc: new Date().toISOString().replace(/\.\d+Z$/, 'Z'),
  word_list: {
    kept: 'outside the repository',
    sha256: createHash('sha256').update(wordsBytes).digest('hex'),
    bytes: wordsBytes.length,
  },
  categories: searches.map((search) => ({
    id: search.id,
    what: search.what,
    patterns: search.expressions.length,
    matches: matches.filter((match) => match.category === search.id).length,
  })),
  files: {
    listed_by_git: files.length,
    searched,
    not_searched_binary: binary.length,
    not_searched_publishers_own: NOT_SEARCHED.map((entry) => ({
      ...entry,
      files: notSearched.get(entry.path),
    })),
    every_path_searched: true,
  },
  matches,
  accepted_matches: acceptedMatches,
  result:
    matches.length === 0
      ? `no match${acceptedMatches.length === 0 ? '' : ` besides ${acceptedMatches.length} accepted with a stated reason`}`
      : `${matches.length} match(es)`,
};
mkdirSync(outFolder, { recursive: true });
writeFileSync(join(outFolder, 'wording-check.json'), `${JSON.stringify(record, null, 2)}\n`);

const lines = [
  '# Wording check of the repository',
  '',
  `Written by \`${COMMAND}\`. Not edited by hand.`,
  '',
  'Every file git would hold was searched for wording that must not be in this repository (`docs/conventions.md`, section 1). The words searched for are not written here or anywhere in the repository; they are in a list kept outside it, identified below by its SHA-256. A match is given as a file and a line, never as the word or the text of the line. Line 0 means the path of the file itself.',
  '',
  `- Run: ${record.run_utc}`,
  `- Word list: ${record.word_list.bytes} bytes, SHA-256 \`${record.word_list.sha256}\``,
  `- Files git would hold: ${files.length}. Searched: ${searched}. Not searched as binary: ${binary.length}. Not searched as a publisher's own: ${[...notSearched.values()].reduce((a, b) => a + b, 0)}. The path of every file was searched.`,
  `- Result: **${record.result}**`,
  '',
  '## What was searched for',
  '',
  '| Category | Patterns | Matches |',
  '| --- | ---: | ---: |',
  ...record.categories.map(
    (category) => `| ${category.what} | ${category.patterns} | ${category.matches} |`,
  ),
  '',
  '## Not searched',
  '',
  "Files that are a publisher's own, kept byte for byte or written by a tool from a registry. Their text is not this project's wording, and names in them are data.",
  '',
  '| Path | Files | Why |',
  '| --- | ---: | --- |',
  ...record.files.not_searched_publishers_own.map(
    (entry) => `| \`${entry.path}\` | ${entry.files} | ${entry.why} |`,
  ),
  '',
  '## Matches',
  '',
  ...(matches.length === 0
    ? ['None.']
    : [
        '| Category | File | Line |',
        '| --- | --- | ---: |',
        ...matches.map((match) => `| ${match.category} | \`${match.file}\` | ${match.line} |`),
      ]),
  '',
  '## Matches accepted with a reason',
  '',
  ...(acceptedMatches.length === 0
    ? ['None.']
    : [
        'Each was read and is kept for the reason given, which is stated in `tools/wording-check.mjs` and applies to that file and that line only.',
        '',
        '| Category | File | Line | Why it is kept |',
        '| --- | --- | ---: | --- |',
        ...acceptedMatches.map(
          (match) => `| ${match.category} | \`${match.file}\` | ${match.line} | ${match.why} |`,
        ),
      ]),
  '',
  '## What this does not show',
  '',
  'A search finds the wording it was given. It does not judge whether a date in a file is evidence or a note of when work was done: that takes reading each date, which this search does not do.',
  '',
];
writeFileSync(join(outFolder, 'wording-check.md'), lines.join('\n'));
console.log(`${record.result}; searched ${searched} files`);
console.log('-> evidence/repository/wording-check.md, wording-check.json');
process.exit(matches.length === 0 ? 0 : 1);
