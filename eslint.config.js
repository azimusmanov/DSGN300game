import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  { ignores: ['**/dist/**', '**/node_modules/**', 'apps/client/public/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      '@typescript-eslint/no-unused-vars': ['warn', { argsIgnorePattern: '^_' }],
    },
  },
  {
    // Architecture rule: the engine must stay deterministic and Phaser-free.
    files: ['packages/engine/src/**/*.ts'],
    rules: {
      'no-restricted-imports': ['error', { patterns: ['phaser', 'phaser/*'] }],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Use the seeded RNG in rng.ts.' },
        {
          object: 'Date',
          property: 'now',
          message: 'The engine counts ticks, not wall-clock time.',
        },
        {
          object: 'performance',
          property: 'now',
          message: 'The engine counts ticks, not wall-clock time.',
        },
      ],
    },
  },
);
