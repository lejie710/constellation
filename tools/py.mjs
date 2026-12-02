// Runs Python from the project's own environment (.venv), the same way on
// Windows and on Linux, so every npm script that needs Python is one line.
//
//   node tools/py.mjs --setup            create .venv and install the pinned test tools
//   node tools/py.mjs -m pipeline build  run anything else with the environment's Python
//
// The pipeline itself uses the standard library only; the environment exists
// for the test runner and so that every machine uses the same interpreter.
import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const venv = join(root, '.venv');
const venvPython =
  process.platform === 'win32' ? join(venv, 'Scripts', 'python.exe') : join(venv, 'bin', 'python');

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, stdio: 'inherit' });
  if (result.error) return { missing: true, status: 1 };
  return { missing: false, status: result.status ?? 1 };
}

function setup() {
  if (!existsSync(venvPython)) {
    const candidates = process.platform === 'win32' ? ['python', 'py'] : ['python3', 'python'];
    let made = false;
    for (const candidate of candidates) {
      const result = run(candidate, ['-m', 'venv', venv]);
      if (!result.missing && result.status === 0) {
        made = true;
        break;
      }
    }
    if (!made) {
      console.error('Could not create .venv: Python 3.12 or later was not found.');
      return 1;
    }
  }
  return run(venvPython, [
    '-m',
    'pip',
    'install',
    '--disable-pip-version-check',
    '--require-hashes',
    '-r',
    'requirements-dev.txt',
  ]).status;
}

const args = process.argv.slice(2);
if (args[0] === '--setup') {
  process.exit(setup());
}
if (!existsSync(venvPython)) {
  console.error('No Python environment yet. Run: npm run setup:python');
  process.exit(1);
}
process.exit(run(venvPython, args).status);
