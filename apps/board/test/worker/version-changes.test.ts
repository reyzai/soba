import type { JWTPayload } from 'jose';

import { runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, expect, it, vi } from 'vitest';

import type { Looks, ScopeStart } from '#server/version-changes.ts';

import { SCOPE_STARTS, VERSION_CHANGES } from '#server/version-changes.ts';

import { ALICE, CI } from './access-token.ts';
import { createVersion, toBoardPath, toHash, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;

const BOARD = 'branch:feat/changes';
const WEEK_MS = 604_800_000;
const UNKNOWN = toHash('unknown');

afterEach(() => {
  vi.useRealTimers();
});

async function put(path: string, body: string, claims: JWTPayload = CI): Promise<number> {
  const { status } = await send(claims, `${toBoardPath(BOARD)}/versions/${path}`, {
    body,
    method: 'PUT',
  });

  return status;
}

async function saveLooks(
  versionId: string,
  looks: Looks,
  claims: JWTPayload = CI,
): Promise<number> {
  return put(`${versionId}/looks`, JSON.stringify({ looks }), claims);
}

async function saveStarts(
  versionId: string,
  starts: readonly ScopeStart[],
  claims: JWTPayload = CI,
): Promise<number> {
  return put(`${versionId}/starts`, JSON.stringify({ starts }), claims);
}

async function publishPage(page: string): Promise<string> {
  return uploadVersion(CI, BOARD, { 'web/iframe.html': page });
}

async function readChangedIds(before: string, now: string): Promise<readonly string[] | null> {
  const path = `${toBoardPath(BOARD)}/versions/${now}/changes?since=${before}`;
  const response = await send(ALICE, path);

  return VERSION_CHANGES.parse(await response.json()).changedIds;
}

async function readStarts(versionId: string): Promise<readonly ScopeStart[]> {
  const response = await send(ALICE, `${toBoardPath(BOARD)}/versions/${versionId}/starts`);

  return SCOPE_STARTS.parse(await response.json()).starts;
}

it('names the states that look different in two versions', async () => {
  const before = await publishPage('looks, before');
  const now = await publishPage('looks, now');

  expect(await readChangedIds(before, now)).toBeNull();

  expect(await saveLooks(before, { 'web/a': '1', 'web/b': '1', 'web/old': '1' })).toBe(NO_CONTENT);
  await saveLooks(now, { 'web/a': '1', 'web/b': '2', 'web/new': '1' });

  expect(await readChangedIds(before, now)).toStrictEqual(['web/b']);
});

it('compares with the version before one that nobody compared', async () => {
  const first = await publishPage('skipped, first');

  await saveLooks(first, { 'web/a': '1', 'web/b': '1' });

  const skipped = await publishPage('skipped, second');
  const now = await publishPage('skipped, third');

  await saveLooks(now, { 'web/a': '2', 'web/b': '1' });

  expect(await readChangedIds(skipped, now)).toStrictEqual(['web/a']);
});

it('keeps the version of a start, which nobody published, as long as an old one', async () => {
  const now = await publishPage('starts, now');
  const { id: head } = await createVersion(CI, BOARD, { 'web/page.html': 'starts, now' });
  const starts: ScopeStart[] = [{ before: head, now: null, scope: 'uncommitted' }];

  expect(await readStarts(now)).toStrictEqual([]);
  expect(await saveStarts(now, starts)).toBe(NO_CONTENT);

  vi.useFakeTimers({ now: Date.now() + WEEK_MS, toFake: ['Date'] });
  await runDurableObjectAlarm(env.BOARDS.getByName(BOARD));

  expect(await readStarts(now)).toStrictEqual(starts);
  expect(await env.BOARDS.getByName(BOARD).hasVersion(head)).toBe(true);
});

it('refuses a start that the board does not have, and other content', async () => {
  const now = await publishPage('refusals');

  expect(await saveStarts(now, [{ before: UNKNOWN, now: null, scope: 'commit' }])).toBe(NOT_FOUND);
  expect(await saveLooks(UNKNOWN, {})).toBe(NOT_FOUND);
  expect(await put(`${now}/looks`, JSON.stringify({ looks: ['web/a'] }))).toBe(BAD_REQUEST);
});

it('lets only the publisher of the board write', async () => {
  const now = await publishPage('rights');

  expect(await saveLooks(now, {}, ALICE)).toBe(FORBIDDEN);
  expect(await saveStarts(now, [], ALICE)).toBe(FORBIDDEN);
});
