import type { OxlintOverride } from 'oxlint';

export const WORKSPACE_FILE_OVERRIDES = [
  // Tauri's IPC exists only inside the app, so no test can reach it for real.
  {
    files: ['apps/desktop/test/render/ipc.ts'],

    rules: {
      'landmines-testing/no-test-doubles': 'off',
    },
  },
  {
    files: ['apps/*/src/server.ts'],

    rules: {
      'import/no-default-export': 'off',
    },
  },
  // The Workers runtime has these two globals, and no environment of Oxlint names them.
  {
    files: ['apps/board/server/**'],

    globals: {
      WebSocketPair: 'readonly',
      WebSocketRequestResponsePair: 'readonly',
    },
  },
  {
    files: ['apps/*/src/**', 'examples/*/src/**', 'packages/ui/src/**'],

    rules: {
      'import/no-nodejs-modules': 'error',
    },
  },
  {
    files: ['**/*.d.ts'],

    rules: {
      'import/unambiguous': 'off',
    },
  },
  // A value that a `beforeAll` hook sets has no value at its declaration.
  {
    files: ['**/*.test.ts', '**/*.test.tsx'],

    rules: {
      'eslint/init-declarations': 'off',
    },
  },
] satisfies OxlintOverride[];
