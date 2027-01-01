import type { JWTPayload } from 'jose';

import { expect, it } from 'vitest';

import type { PageUseList, SeenPage } from '#server/page-uses.ts';

import { PAGE_USE_LIST } from '#server/page-uses.ts';
import { VERSION_CHANGES } from '#server/version-changes.ts';

import { ALICE, CI } from './access-token.ts';
import { toBoardPath, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;

const BOARD = 'branch:feat/page-uses';
const USES = `${toBoardPath(BOARD)}/page-uses`;
const PRINT_LENGTH = 64;
const PRINT = 'a'.repeat(PRINT_LENGTH);

const PAGE: SeenPage = {
  build: '',
  classes: ['card'],
  functions: ['abcdefgh'],
  id: 'web/a',
  print: PRINT,
  scripts: [],
  view: '1440 900',
};

// A version with the states that the pages name.
async function publishPages(text: string): Promise<string> {
  const entries = ['a', 'b'].map((id) => [id, { id, name: id, tags: [], title: 'Cart' }] as const);

  return uploadVersion(CI, BOARD, {
    'storybooks.json': JSON.stringify({ prefixes: ['web'] }),
    'web/iframe.html': text,
    'web/index.json': JSON.stringify({ entries: Object.fromEntries(entries) }),
  });
}

async function sendPages(
  pages: readonly Partial<SeenPage>[],
  claims: JWTPayload = ALICE,
): Promise<number> {
  const { status } = await send(claims, USES, {
    body: JSON.stringify({ pages: pages.map((page) => ({ ...PAGE, ...page })) }),
    headers: { 'content-type': 'application/json', 'sec-fetch-site': 'same-origin' },
    method: 'POST',
  });

  return status;
}

async function readUses(after: number): Promise<PageUseList> {
  const response = await send(CI, `${USES}?after=${String(after)}`);

  return PAGE_USE_LIST.parse(await response.json());
}

it('gives the publisher each new use once', async () => {
  const build = await publishPages('uses');

  expect(await sendPages([{ build }])).toBe(NO_CONTENT);

  const { last, uses } = await readUses(0);

  expect(uses).toStrictEqual([{ classes: ['card'], functions: ['abcdefgh'], id: 'web/a' }]);

  await sendPages([{ build }]);

  expect(await readUses(last)).toStrictEqual({ last, uses: [] });

  await sendPages([{ build, functions: ['12345678'] }]);

  const next = await readUses(last);

  expect(next.uses).toMatchObject([{ functions: ['12345678'] }]);
});

it('counts a state as unchanged when its page looks the same in both versions', async () => {
  const before = await publishPages('prints, before');
  const now = await publishPages('prints, now');
  const path = `${toBoardPath(BOARD)}/versions`;

  await Promise.all(
    [before, now].map(async (version) =>
      send(CI, `${path}/${version}/looks`, {
        body: JSON.stringify({ looks: { 'web/a': version, 'web/b': version } }),
        method: 'PUT',
      }),
    ),
  );

  await sendPages([
    { build: before },
    { build: now },
    { build: before, id: 'web/b' },
    { build: now, id: 'web/b', view: '390 844' },
  ]);

  const response = await send(ALICE, `${path}/${now}/changes?since=${before}`);

  // The two looks at the other page have different sizes, so they say nothing.
  expect(VERSION_CHANGES.parse(await response.json()).changedIds).toStrictEqual(['web/b']);
});

it('takes pages only from the board of a person, and only as the schema has them', async () => {
  expect(await sendPages([{}], CI)).toBe(FORBIDDEN);
  expect(await sendPages([{ print: 'short' }])).toBe(BAD_REQUEST);
});

it('keeps nothing of a state or a version that the board does not have', async () => {
  const build = await publishPages('unknown');
  const { last } = await readUses(0);

  await sendPages([{ build, id: 'web/other' }, { build: 'f'.repeat(PRINT_LENGTH) }]);

  expect(await readUses(last)).toStrictEqual({ last, uses: [] });
});
