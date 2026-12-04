import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/',
      'build/',
      'node_modules/',
      '.venv/',
      'test-results/',
      'playwright-report/',
      'data/',
      'evidence/',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    languageOptions: {
      globals: { console: 'readonly', process: 'readonly' },
    },
  },
  {
    // src/core is pure domain code: no drawing library, no orbit library, and
    // nothing from the parts of the site that are built on top of it.
    files: ['src/core/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['three', 'three/*', 'satellite.js', '**/orbit/**', '**/db/**'],
              message: 'src/core imports nothing outside src/core. See docs/architecture.md.',
            },
          ],
        },
      ],
    },
  },
  {
    // src/orbit runs in a worker: it may use src/core and the orbit library only.
    files: ['src/orbit/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['three', 'three/*', '**/db/**'],
              message:
                'src/orbit imports only src/core and the orbit library. See docs/architecture.md.',
            },
          ],
        },
      ],
    },
  },
);
