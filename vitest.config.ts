import { defineConfig } from 'vitest/config';

// Unit tests: beside the code they test, or in tests/unit when they span modules.
export default defineConfig({
  test: {
    include: ['src/**/*.test.ts', 'tests/unit/**/*.test.ts', 'tools/**/*.test.ts'],
    environment: 'node',
    passWithNoTests: false,
  },
});
