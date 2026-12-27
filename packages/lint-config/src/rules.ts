import type { DummyRuleMap } from 'oxlint';

import { IMPORT_BOUNDARIES } from './boundaries.ts';
import { PADDING_LINES } from './padding-lines.ts';
import { ACCESSIBILITY_RULES } from './react-doctor/accessibility.ts';
import { BUG_RULES } from './react-doctor/bugs.ts';
import { FRAMEWORK_BUG_RULES } from './react-doctor/framework-bugs.ts';
import { MAINTAINABILITY_RULES } from './react-doctor/maintainability.ts';
import { PERFORMANCE_RULES } from './react-doctor/performance.ts';
import { SECURITY_RULES } from './react-doctor/security.ts';
import { WEBGL_BUG_RULES } from './react-doctor/webgl-bugs.ts';

export const RULES = {
  '@stylistic/jsx-newline': ['error', { allowMultilines: true, prevent: true }],
  '@stylistic/padding-line-between-statements': PADDING_LINES,
  'anti-slop/no-chained-type-assertions': 'error',
  'anti-slop/no-conditional-empty-object-spread': 'error',
  'anti-slop/no-known-value-widening': 'error',
  'anti-slop/no-module-mocking': 'error',
  'anti-slop/no-object-parameters': 'error',
  'anti-slop/no-reflect-apply': 'error',
  'anti-slop/no-reflect-get': 'error',
  'anti-slop/no-runtime-typeof': 'error',
  'anti-slop/no-shape-in-symbol-names': 'error',
  'anti-slop/no-unknown-parameters': 'error',
  'anti-slop/no-unknown-returns': 'error',
  'anti-slop/no-unknown-type-aliases': 'error',
  'anti-slop/no-unsafe-dictionary-type': 'error',
  'anti-slop/no-widen-then-assert': 'error',
  'anti-slop/require-safety-comment-for-type-assertion': 'error',
  'boundaries/dependencies': IMPORT_BOUNDARIES,
  'clean-code/no-trailing-preposition-in-function-names': 'error',
  'clean-code/require-verb-first-function-names': 'error',

  'complexity/complexity': [
    'error',
    {
      cognitive: 25,
      cyclomatic: 25,
    },
  ],

  // A wrapped `//` comment continues a sentence, so its next line may start lower case.
  'eslint/capitalized-comments': ['error', 'always', { ignoreConsecutiveComments: true }],

  'eslint/class-methods-use-this': 'off',
  'eslint/complexity': 'off',
  'eslint/func-style': ['error', 'declaration'],

  // React Flow, d3 and DOMRect take a point only as `{ x, y }`.
  'eslint/id-length': ['error', { exceptions: ['x', 'y'] }],

  'eslint/max-lines': 'off',
  'eslint/max-lines-per-function': ['error', { max: 100 }],
  'eslint/max-statements': ['error', { max: 20 }],

  'eslint/no-duplicate-imports': [
    'error',
    {
      allowSeparateTypeImports: true,
    },
  ],

  'eslint/no-magic-numbers': [
    'error',
    {
      ignore: [-1, 0, 1, 2],
      ignoreArrayIndexes: true,
      ignoreDefaultValues: true,
      ignoreEnums: true,
      ignoreNumericLiteralTypes: true,
      ignoreReadonlyClassProperties: true,
      ignoreTypeIndexes: true,
    },
  ],

  'eslint/no-ternary': 'off',
  'eslint/no-undefined': 'off',
  'eslint/one-var': ['error', 'never'],
  'eslint/require-await': 'off',
  'eslint/sort-imports': 'off',
  'eslint/sort-keys': 'off',
  'import/exports-last': 'off',
  'import/group-exports': 'off',

  'import/max-dependencies': [
    'error',
    {
      ignoreTypeImports: true,
      max: 20,
    },
  ],

  'import/no-cycle': [
    'error',
    {
      ignoreTypes: true,
    },
  ],

  'import/no-named-export': 'off',
  'import/no-nodejs-modules': 'off',
  'import/prefer-default-export': 'off',
  'landmines-structure/package-exports': 'error',
  'landmines-structure/test-file-names': 'error',
  'landmines-testing/no-fixed-sleep': 'error',
  // Real processes and a real run of oxlint outlast the default time of a test.
  'landmines-testing/no-flake-masking': [
    'error',
    {
      allow: {
        'packages/oxlint-plugin-clean-code/src/fixtures.test.ts': 1,
        'packages/test-config/src/index.ts': 1,
      },
    },
  ],
  'landmines-testing/no-test-doubles': 'error',
  'landmines-testing/no-unsignaled-poll': 'error',
  'landmines-testing/strict-msw': 'error',
  'node/no-top-level-await': 'off',
  'oxc/no-async-await': 'off',
  'oxc/no-optional-chaining': 'off',
  'oxc/no-rest-spread-properties': 'off',
  ...ACCESSIBILITY_RULES,
  ...BUG_RULES,
  ...FRAMEWORK_BUG_RULES,
  ...MAINTAINABILITY_RULES,
  ...PERFORMANCE_RULES,
  ...SECURITY_RULES,
  ...WEBGL_BUG_RULES,
  'tailwindcss/consistent-variant-order': 'error',
  'tailwindcss/enforce-canonical': 'error',
  'tailwindcss/enforce-consistent-important-position': 'error',
  'tailwindcss/enforce-consistent-line-wrapping': 'off',
  'tailwindcss/enforce-consistent-variable-syntax': 'error',
  'tailwindcss/enforce-logical': 'off',
  'tailwindcss/enforce-negative-arbitrary-values': 'error',
  'tailwindcss/enforce-physical': 'error',
  'tailwindcss/enforce-shorthand': 'error',
  'tailwindcss/enforce-sort-order': 'error',
  'tailwindcss/max-class-count': 'error',

  // `runtime` passes a variable the theme does not define, so it needs the design system in `settings`.
  // `allow` matches a prefix of the class with its variants removed.
  'tailwindcss/no-arbitrary-value': [
    'error',
    {
      allowVariables: 'runtime',
      allow: [
        'min-w-[calc(var(--anchor-width)+--spacing(7))]',
        'max-h-[min(calc(--spacing(72)---spacing(9)),calc(var(--available-height)---spacing(9)))]',
        'translate-y-[calc(-50%-2px)]',
        'translate-x-[1.5px]',
        'translate-x-[-1.5px]',
        'max-w-[calc(100%-2rem)]',
        'rounded-[min(var(--radius-4xl),24px)]',
        '[--cell-radius:var(--radius-md)]',
        '[--normal-bg:var(--card)]',
        '[--normal-border:var(--border)]',
        '[--normal-text:var(--card-foreground)]',
        '[--border-radius:var(--radius)]',
        '[--cell-size:--spacing(7)]',
        '[--cell-size:--spacing(12)]',
        'translate-x-[calc(100%-4px)]',
        'rounded-[inherit]',
      ],
    },
  ],

  'tailwindcss/no-conflicting-classes': 'error',
  'tailwindcss/no-contradicting-variants': 'error',
  'tailwindcss/no-dark-without-light': 'error',
  'tailwindcss/no-deprecated-classes': 'error',
  'tailwindcss/no-duplicate-classes': 'error',
  'tailwindcss/no-hardcoded-colors': 'error',
  'tailwindcss/no-restricted-classes': 'error',
  // React Flow's opt-out classes stop a drag, a pan or a wheel zoom from inside a node.
  'tailwindcss/no-unknown-classes': ['error', { allowlist: ['nodrag', 'nopan', 'nowheel'] }],
  'tailwindcss/no-unnecessary-arbitrary-value': 'error',
  'tailwindcss/no-unnecessary-whitespace': 'error',
  'tailwindcss/prefer-scale-token': 'error',
  'tailwindcss/prefer-theme-tokens': 'error',

  'typescript/only-throw-error': 'error',
  'typescript/prefer-readonly-parameter-types': 'off',
  'unicorn/no-array-reduce': 'off',
  'unicorn/no-null': 'off',
  'unicorn/no-useless-undefined': 'off',
  'unicorn/text-encoding-identifier-case': ['error', { withDash: true }],
} satisfies DummyRuleMap;
