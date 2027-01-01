import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { runInTurn } from './build-turn.ts';

let home = '';

beforeEach(async () => {
  home = await mkdtemp(path.join(tmpdir(), 'soba-turn-'));
  vi.stubEnv('HOME', home);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  await rm(home, { force: true, recursive: true });
});

it('starts a build only after the one before has ended', async () => {
  const steps: string[] = [];
  const firstBuild = Promise.withResolvers<null>();
  const firstStart = Promise.withResolvers<null>();

  const first = runInTurn(async () => {
    steps.push('first starts');
    firstStart.resolve(null);
    await firstBuild.promise;
    steps.push('first ends');
  });

  await firstStart.promise;

  const second = runInTurn(async () => {
    await Promise.resolve();
    steps.push('second starts');
  });

  firstBuild.resolve(null);
  await Promise.all([first, second]);

  expect(steps).toStrictEqual(['first starts', 'first ends', 'second starts']);
});

it('gives the turn to the next build after one that fails', async () => {
  const failed = runInTurn(async () => {
    await Promise.reject(new Error('No Storybook.'));
  });

  await expect(failed).rejects.toThrow('No Storybook.');

  const next = await runInTurn(async () => {
    await Promise.resolve();

    return 'built';
  });

  expect(next).toBe('built');
});
