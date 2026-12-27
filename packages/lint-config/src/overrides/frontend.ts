import type { OxlintOverride } from 'oxlint';

export const FRONTEND_OVERRIDES = [
  {
    files: ['**/*.tsx'],

    rules: {
      'eslint/max-lines-per-function': 'off',
      'typescript/no-misused-promises': ['error', { checksVoidReturn: { attributes: false } }],

      // This rule has no option to exclude JSX attributes.
      'typescript/strict-void-return': 'off',
    },
  },
  {
    files: ['apps/*/src/**', 'examples/*/src/**', 'packages/ui/**'],
    plugins: ['react', 'react-perf', 'jsx-a11y'],

    rules: {
      // A scrollable section is a region by default, and a region must stay keyboard focusable,
      // so the default `tabpanel` role gains the `section` tag.
      'jsx-a11y/no-noninteractive-tabindex': ['error', { roles: ['tabpanel'], tags: ['section'] }],

      'react/forbid-component-props': 'off',
      'react/jsx-filename-extension': 'off',

      'react/jsx-max-depth': [
        'error',
        {
          max: 10,
        },
      ],

      'react/jsx-no-literals': 'off',
      'react/react-in-jsx-scope': 'off',
      'react_perf/jsx-no-new-array-as-prop': 'off',
      'react_perf/jsx-no-new-function-as-prop': 'off',
      'react_perf/jsx-no-new-object-as-prop': 'off',
    },
  },
  {
    files: ['packages/ui/src/components/ui/**'],
    plugins: ['react', 'react-perf', 'jsx-a11y'],

    rules: {
      'jsx-a11y/label-has-associated-control': 'off',
      'jsx-a11y/prefer-tag-over-role': 'off',
      'react-doctor/jsx-props-no-spreading': 'off',
      'react/jsx-props-no-spreading': 'off',
      'react/no-multi-comp': 'off',
    },
  },
  {
    files: ['packages/ui/src/components/ui/frame/**'],

    rules: {
      'tailwindcss/no-arbitrary-value': 'off',
    },
  },
  {
    files: ['packages/ui/src/components/ui/slider/**'],

    rules: {
      'react-doctor/no-transitioned-focus-ring': 'off',
    },
  },
  {
    files: ['packages/ui/src/components/ui/*/index.ts'],

    rules: {
      'oxc/no-barrel-file': 'off',
    },
  },
  {
    files: ['packages/ui/src/components/ui/input-group/input-group.tsx'],
    plugins: ['react', 'react-perf', 'jsx-a11y'],

    rules: {
      'jsx-a11y/click-events-have-key-events': 'off',
      'jsx-a11y/no-noninteractive-element-interactions': 'off',
      'react-doctor/click-events-have-key-events': 'off',
    },
  },
] satisfies OxlintOverride[];
