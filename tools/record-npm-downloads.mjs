// Records which package archives the lockfile names and which of them were
// downloaded to this machine: address, size, SHA-256 and the time each archive
// was written to npm's local cache.
//
//   node tools/record-npm-downloads.mjs
//
// Writes evidence/downloads/npm-packages.json. Run it after the lockfile
// changes, on the machine that ran the install.
//
// The lockfile already fixes every archive by address and SHA-512. This file
// adds what the lockfile cannot say: that the archive was really fetched here,
// when, and how many bytes it was. An archive the lockfile names only for
// another operating system is listed as not downloaded.
import { Buffer } from 'node:buffer';
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const out = join(root, 'evidence', 'downloads', 'npm-packages.json');

const cache = execSync('npm config get cache', { cwd: root, encoding: 'utf8' }).trim();

const lock = JSON.parse(readFileSync(join(root, 'package-lock.json'), 'utf8'));
const packages = [];
for (const [location, entry] of Object.entries(lock.packages)) {
  if (location === '') continue;
  const [algorithm, base64] = entry.integrity.split('-');
  const hex = Buffer.from(base64, 'base64').toString('hex');
  const cached = join(
    cache,
    '_cacache',
    'content-v2',
    algorithm,
    hex.slice(0, 2),
    hex.slice(2, 4),
    hex.slice(4),
  );
  const record = {
    name: location.replace(/^.*node_modules\//, ''),
    version: entry.version,
    url: entry.resolved,
    integrity: entry.integrity,
    downloaded: false,
  };
  if (existsSync(cached)) {
    const bytes = readFileSync(cached);
    const again = createHash(algorithm).update(bytes).digest('base64');
    if (again !== base64) {
      throw new Error(`cached archive does not match the lockfile: ${record.name}`);
    }
    record.downloaded = true;
    record.bytes = bytes.length;
    record.sha256 = createHash('sha256').update(bytes).digest('hex');
    record.cached_utc = statSync(cached).mtime.toISOString();
  }
  packages.push(record);
}
packages.sort((a, b) =>
  a.name === b.name ? a.version.localeCompare(b.version) : a.name < b.name ? -1 : 1,
);

const downloaded = packages.filter((item) => item.downloaded);
const report = {
  command: 'node tools/record-npm-downloads.mjs',
  registry: 'https://registry.npmjs.org/',
  node: process.version,
  platform: `${process.platform}-${process.arch}`,
  lockfile_sha256: createHash('sha256')
    .update(readFileSync(join(root, 'package-lock.json')))
    .digest('hex'),
  packages_in_lockfile: packages.length,
  packages_downloaded_here: downloaded.length,
  bytes_downloaded_here: downloaded.reduce((sum, item) => sum + item.bytes, 0),
  packages,
};

mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, JSON.stringify(report, null, 2) + '\n');
console.log(
  `${report.packages_in_lockfile} archives in the lockfile, ${report.packages_downloaded_here} downloaded here, ` +
    `${report.bytes_downloaded_here} bytes -> evidence/downloads/npm-packages.json`,
);
