import type { OxlintConfig } from 'oxlint';

import path from 'node:path';
import { fileURLToPath } from 'node:url';

// Node loads this file from its real path, not through the node_modules link, so the root is three levels up.
const REPO_ROOT = path.resolve(import.meta.dirname, '../../..');

// The boundaries plugin loads a resolver with `require` from a path key. A folder makes `require` read
// `main`, the CommonJS build.
const TYPESCRIPT_RESOLVER = path.dirname(
  fileURLToPath(import.meta.resolve('eslint-import-resolver-typescript/package.json')),
);

// Several cold loads of the design system share one machine, and then pass the 60 s default of the plugin.
const DESIGN_SYSTEM_TIMEOUT_MS = 180_000;

// `bun lint` runs in the root, and the Tailwind plugin matches the globs against the path from there. The
// components of `packages/ui` have no stylesheet of their own: the board loads them.
const ENTRY_POINTS = [
  { files: 'apps/desktop/**', use: path.join(REPO_ROOT, 'apps/desktop/src/app.css') },
  {
    files: 'examples/night-train/**',
    use: path.join(REPO_ROOT, 'examples/night-train/src/app.css'),
  },
  { files: '**', use: path.join(REPO_ROOT, 'apps/board/src/app.css') },
];

export const SETTINGS = {
  'boundaries/elements': [
    { capture: ['workspace'], partialMatch: false, pattern: 'apps/*', type: 'app' },
    { capture: ['workspace'], partialMatch: false, pattern: 'examples/*', type: 'example' },
    { capture: ['workspace'], partialMatch: false, pattern: 'packages/*', type: 'package' },
  ],

  'boundaries/legacy-templates': false,

  // The plugin matches element patterns from this root, and its default is the working directory.
  'boundaries/root-path': REPO_ROOT,

  'import/resolver': {
    [TYPESCRIPT_RESOLVER]: true,
  },

  react: {
    version: '19',
  },

  // Without a root, a fragment link finds a target id only in its own file.
  // The plugin's own CLI fills `projectIndexModuleSources` from one scan. Without the list, each
  // Remotion rule walks the whole root again for every JSX file, `target/` included. The repo
  // imports no `remotion` and no `next/og`, so the list stays empty until it does.
  'react-doctor': {
    projectIndexModuleSources: [],
    rootDirectory: REPO_ROOT,
  },

  // The plugin resolves a relative entry point from the nearest `.oxlintrc.json`, which a TS config is not.
  tailwindcss: {
    entryPoint: ENTRY_POINTS,
    timeout: DESIGN_SYSTEM_TIMEOUT_MS,
  },
} satisfies OxlintConfig['settings'];
