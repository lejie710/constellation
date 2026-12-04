import { defineConfig } from 'vitest/config';

// Verification runs: checks of the site's own code path against outside
// references. Kept apart from unit tests so each can be run and reported alone.
export default defineConfig({
  test: {
    include: ['verification/**/*.verify.ts'],
    environment: 'node',
    passWithNoTests: false,
  },
});
