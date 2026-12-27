import type { OxlintOverride } from 'oxlint';

export const TOOL_ENTRY_POINT_OVERRIDES = [
  {
    files: [
      '**/*.config.ts',
      '**/*.stories.tsx',
      '**/.storybook/main.ts',
      '**/.storybook/preview.tsx',
      'packages/oxlint-plugin-clean-code/src/index.ts',
    ],

    rules: {
      'import/no-default-export': 'off',
    },
  },
  {
    files: ['**/.storybook/preview.tsx'],

    rules: {
      'import/no-unassigned-import': ['error', { allow: ['**/*.css'] }],
    },
  },
] satisfies OxlintOverride[];
