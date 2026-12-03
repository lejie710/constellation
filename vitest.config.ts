import { defineConfig } from 'vitest/config';

// Unit tests: beside the code they test, or in tests/unit when they span modules.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts', 'tools/**/*.test.ts'],
    environment: 'node',
    // Several tests read every row of the snapshot, which takes seconds and, on a machine busy
    // with other work, more than the default limit of five. A slow machine is not a failed rule.
    testTimeout: 30_000,
    passWithNoTests: false,
  },
});
