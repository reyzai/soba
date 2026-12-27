import type { ExternalPluginsConfig, OxlintConfig, OxlintEnv, RuleCategories } from 'oxlint';

import { fileURLToPath } from 'node:url';

export const CATEGORIES = {
  correctness: 'error',
  nursery: 'error',
  pedantic: 'error',
  perf: 'error',
  restriction: 'error',
  style: 'error',
  suspicious: 'error',
} satisfies RuleCategories;

export const ENV = {
  browser: true,
  builtin: true,
  node: true,
} satisfies OxlintEnv;

export const IGNORE_PATTERNS = [
  'apps/*/worker-configuration.d.ts',
  'packages/oxlint-plugin-anti-slop/src/**',
  'packages/oxlint-plugin-clean-code/fixtures/**',
  '**/*.gen.ts',
  '**/dist/**',
  '**/storybook-static/**',
  '**/.wrangler/**',
];

// The root declares no plugin, so a package name would not resolve from the root config.
// An absolute path loads each plugin from this package. Knip counts only a literal argument.
export const JS_PLUGINS = [
  {
    name: 'react-doctor',
    specifier: fileURLToPath(import.meta.resolve('oxlint-plugin-react-doctor')),
  },
  {
    name: 'anti-slop',
    specifier: fileURLToPath(import.meta.resolve('@soba/oxlint-plugin-anti-slop')),
  },
  {
    name: 'complexity',
    specifier: fileURLToPath(import.meta.resolve('oxlint-plugin-complexity')),
  },
  {
    name: 'tailwindcss',
    specifier: fileURLToPath(import.meta.resolve('oxlint-tailwindcss')),
  },
  {
    name: 'clean-code',
    specifier: fileURLToPath(import.meta.resolve('@soba/oxlint-plugin-clean-code')),
  },
  {
    name: '@stylistic',
    specifier: fileURLToPath(import.meta.resolve('@stylistic/eslint-plugin')),
  },
  // ESLint's own rules that oxlint does not implement natively, under the `eslint-js/` prefix.
  {
    name: 'eslint-js',
    specifier: fileURLToPath(import.meta.resolve('oxlint-plugin-eslint')),
  },
  {
    name: 'boundaries',
    specifier: fileURLToPath(import.meta.resolve('eslint-plugin-boundaries')),
  },
  {
    name: 'landmines-testing',
    specifier: fileURLToPath(import.meta.resolve('@interfere/landmines/testing')),
  },
  {
    name: 'landmines-structure',
    specifier: fileURLToPath(import.meta.resolve('@interfere/landmines/structure')),
  },
] satisfies ExternalPluginsConfig;

export const OPTIONS = {
  denyWarnings: true,
  typeAware: true,
  typeCheck: false,
} satisfies OxlintConfig['options'];

export const PLUGINS = [
  'eslint',
  'typescript',
  'unicorn',
  'oxc',
  'import',
  'promise',
  'node',
] satisfies OxlintConfig['plugins'];
