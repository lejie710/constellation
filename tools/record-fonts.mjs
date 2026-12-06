// Records the typefaces shipped with the site: evidence/downloads/fonts.json.
//
//   node tools/record-fonts.mjs
//
// For each file in public/fonts it writes the size and the SHA-256, and for
// each family the copyright lines, read from the first paragraph of the
// licence text that is shipped beside the files. Those lines name the upstream
// project of Newsreader and of Sofia Sans; that of Cascadia Mono is named in
// NOTICE.md. What a file holds can be checked against this record at any time.
//
// What the record cannot say is stated in it: the address and the time of the
// download were not written down when the files were fetched.
import { createHash } from 'node:crypto';
import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT = resolve(import.meta.dirname, '..');
const FOLDER = resolve(ROOT, 'public/fonts');

const FAMILIES = [
  { family: 'Newsreader', licence: 'LICENSE-Newsreader.txt', files: /^newsreader-/ },
  { family: 'Sofia Sans', licence: 'LICENSE-SofiaSans.txt', files: /^sofia-sans-/ },
  { family: 'Cascadia Mono', licence: 'LICENSE-CascadiaMono.txt', files: /^cascadia-mono-/ },
];

const describe = (name) => {
  const bytes = readFileSync(resolve(FOLDER, name));
  return {
    path: `public/fonts/${name}`,
    bytes: bytes.length,
    sha256: createHash('sha256').update(bytes).digest('hex'),
  };
};

const names = readdirSync(FOLDER).sort();
const families = FAMILIES.map(({ family, licence, files }) => {
  const text = readFileSync(resolve(FOLDER, licence), 'utf8');
  if (!text.includes('SIL OPEN FONT LICENSE Version 1.1')) {
    throw new Error(`${licence} is not the SIL Open Font Licence 1.1`);
  }
  return {
    family,
    licence: 'SIL Open Font Licence 1.1',
    // The copyright lines are the text's first paragraph: one line, or several joined by a space.
    copyright: (text.split(/\r?\n\r?\n/)[0] ?? '')
      .split(/\r?\n/)
      .map((line) => line.trim())
      .join(' ')
      .trim(),
    licence_file: describe(licence),
    files: names.filter((name) => files.test(name)).map(describe),
  };
});

const listed = new Set(
  families.flatMap((f) => [f.licence_file.path, ...f.files.map((x) => x.path)]),
);
const unlisted = names.filter((name) => !listed.has(`public/fonts/${name}`));
if (unlisted.length > 0) {
  throw new Error(`public/fonts holds files no family accounts for: ${unlisted.join(', ')}`);
}

const record = {
  command: 'node tools/record-fonts.mjs',
  what: 'Latin subsets in WOFF2 form, one file per weight the page uses',
  not_recorded:
    'The address and the time of the download were not written down when the files were fetched. The upstream project of Newsreader and of Sofia Sans is named in its copyright line; that of Cascadia Mono, github.com/microsoft/cascadia-code, is named in NOTICE.md.',
  families,
};
mkdirSync(resolve(ROOT, 'evidence/downloads'), { recursive: true });
writeFileSync(
  resolve(ROOT, 'evidence/downloads/fonts.json'),
  `${JSON.stringify(record, null, 2)}\n`,
);
console.log(`${String(families.reduce((n, f) => n + f.files.length, 0))} font files recorded`);
