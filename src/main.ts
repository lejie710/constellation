import { formatCount } from './core/phrases.ts';

// Entry point of the site. For now it proves the toolchain end to end: the
// sentence below is produced by tested code from src/core and reaches the page.
const status = document.querySelector<HTMLParagraphElement>('#status');
if (status) {
  status.textContent = `In development. Objects drawn: ${formatCount(0)}. No data is loaded yet.`;
  status.dataset['ready'] = 'true';
}
