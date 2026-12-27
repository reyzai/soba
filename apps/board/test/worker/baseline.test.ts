import { runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';

import type { Baseline } from '#server/baseline.ts';

import { VERSION_BASELINE } from '#server/baseline.ts';

import { ALICE, CI } from './access-token.ts';
import { toBoardPath, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const NOT_FOUND = 404;

const MAIN = 'branch:main';

const OLD_VERSION_LIFETIME_MS = 2_592_000_000;

afterEach(() => {
  vi.useRealTimers();
});

async function requestBaseline(board: string, versionId: string): Promise<Response> {
  return send(ALICE, `${toBoardPath(board)}/versions/${versionId}/baseline`);
}

async function readBaseline(board: string, versionId: string): Promise<Baseline | null> {
  const response = await requestBaseline(board, versionId);

  return VERSION_BASELINE.parse(await response.json()).baseline;
}

async function publishPage(board: string, page: string): Promise<string> {
  return uploadVersion(CI, board, { 'web/iframe.html': page });
}

it('compares a branch with the version that the main board shows', async () => {
  const board = 'branch:feature/invite';

  await publishPage(MAIN, 'main, before');

  const main = await publishPage(MAIN, 'main');
  const version = await publishPage(board, 'invite');

  expect(await readBaseline(board, version)).toStrictEqual({ board: MAIN, version: main });
});

it('compares a version of the main board with the one that it showed before', async () => {
  const first = await publishPage(MAIN, 'first');
  const second = await publishPage(MAIN, 'second');

  expect(await readBaseline(MAIN, second)).toStrictEqual({ board: MAIN, version: first });

  await publishPage(MAIN, 'first');

  expect(await readBaseline(MAIN, first)).toStrictEqual({ board: MAIN, version: second });
});

it('compares with nothing when the version before is gone', async () => {
  await publishPage(MAIN, 'soon gone');

  const version = await publishPage(MAIN, 'last');

  vi.useFakeTimers({ now: Date.now() + OLD_VERSION_LIFETIME_MS * 2, toFake: ['Date'] });
  await runDurableObjectAlarm(env.BOARDS.getByName(MAIN));

  expect(await readBaseline(MAIN, version)).toBeNull();
});

it('knows no baseline of an unknown version', async () => {
  const response = await requestBaseline('branch:unknown-version', 'none');

  expect(response.status).toBe(NOT_FOUND);
  expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_VERSION' });
});
