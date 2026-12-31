import { test } from 'vitest';

import { startServerStack } from './server-stack.fixture.ts';
import { Workspace } from './share-command.fixture.ts';

export const BOARD = 'branch:feat/cart';

// A server for the tests of a file, and for each test a repository of its own on the branch of the board.
export const it = test
  .extend('branch', () => 'feat/cart')
  .extend('startServer', { scope: 'file' }, () => startServerStack)
  .extend('edge', { scope: 'file' }, async ({ startServer }, { onCleanup }) => {
    const stack = await startServer();

    onCleanup(async () => stack.close());

    return stack.edge;
  })
  .extend('workspace', async ({ branch }, { onCleanup }) => {
    const workspace = await Workspace.create(branch);

    onCleanup(async () => workspace.remove());

    return workspace;
  });
