import { defineConfig } from '@playwright/test';

const PORT = 4173;

// End-to-end tests run against the built site, served on the loopback address
// only, in the Chrome already installed on the machine. No browser is downloaded.
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: true,
  // Each page places every object once a second and draws without a graphics card here. With
  // more pages at once than this, the tests that read the picture or wait on the clock begin to miss.
  workers: 3,
  forbidOnly: true,
  retries: 0,
  // A page computes every object before its first picture; a test may wait for several seconds of it.
  timeout: 90_000,
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${PORT}/`,
    channel: 'chrome',
    headless: true,
  },
  webServer: {
    command: 'npm run preview',
    url: `http://127.0.0.1:${PORT}/`,
    reuseExistingServer: false,
    timeout: 60_000,
  },
});
