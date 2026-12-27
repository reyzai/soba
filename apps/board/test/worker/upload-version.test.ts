import { describe, expect, it } from 'vitest';

import { ALICE, ALICES_BOARD, BOB, CI } from './access-token.ts';
import {
  createVersion,
  publishVersion,
  requestVersion,
  toBoardPath,
  toFilePath,
  toHash,
  toStoryUrl,
  uploadFile,
  uploadVersion,
} from './upload.ts';
import { send } from './worker-request.ts';

const OK = 200;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const CONTENT_TOO_LARGE = 413;
const UNPROCESSABLE = 422;

const MAX_MANIFEST_BYTES = 1_048_576;
const MAX_FILE_BYTES = 26_214_400;

const BRANCH_BOARD = 'branch:feat/new-menu';

const PAGE = '<p>Overview</p>';
const NEW_PAGE = '<p>Overview, redesigned</p>';
const SCRIPT = 'draw()';

async function readFile(board: string, versionId: string, file: string): Promise<string> {
  const response = await send(ALICE, toStoryUrl(board, versionId, file));

  return response.text();
}

it('asks only for the files that the board does not hold', async () => {
  const board = 'branch:only-missing-files';

  await uploadVersion(CI, board, { 'web/iframe.html': PAGE, 'web/main.js': SCRIPT });

  const { missing } = await createVersion(CI, board, {
    'web/iframe.html': NEW_PAGE,
    'web/main.js': SCRIPT,
    'admin/iframe.html': NEW_PAGE,
  });

  expect(missing).toStrictEqual([toHash(NEW_PAGE)]);
});

it('gives the same content the same version', async () => {
  const first = await uploadVersion(ALICE, ALICES_BOARD, { 'a.html': PAGE, 'b.js': SCRIPT });
  const second = await createVersion(ALICE, ALICES_BOARD, { 'b.js': SCRIPT, 'a.html': PAGE });

  expect(second).toStrictEqual({ id: first, missing: [] });
});

it('publishes a version only when it holds every file', async () => {
  const board = 'branch:incomplete';
  const { id } = await createVersion(CI, board, { 'web/iframe.html': PAGE, 'web/main.js': SCRIPT });

  await uploadFile(CI, board, PAGE);

  const early = await publishVersion(CI, board, id);

  expect(early.status).toBe(CONFLICT);
  expect(await early.json()).toStrictEqual({ error: 'FILES_MISSING' });

  await uploadFile(CI, board, SCRIPT);

  const complete = await publishVersion(CI, board, id);

  expect(complete.status).toBe(NO_CONTENT);
});

it('keeps the files of an open version while a new version takes the board', async () => {
  const first = await uploadVersion(ALICE, ALICES_BOARD, { 'web/iframe.html': PAGE });
  const second = await uploadVersion(ALICE, ALICES_BOARD, { 'web/iframe.html': NEW_PAGE });

  expect(await readFile(ALICES_BOARD, first, 'web/iframe.html')).toBe(PAGE);
  expect(await readFile(ALICES_BOARD, second, 'web/iframe.html')).toBe(NEW_PAGE);
});

describe('refuses', () => {
  it('a file whose content does not match its hash', async () => {
    const board = 'branch:wrong-content';
    const { id } = await createVersion(CI, board, { 'web/iframe.html': PAGE });

    const upload = await send(CI, toFilePath(board, PAGE), { body: SCRIPT, method: 'PUT' });

    expect(upload.status).toBe(UNPROCESSABLE);
    expect(await upload.json()).toStrictEqual({ error: 'HASH_MISMATCH' });

    const publish = await publishVersion(CI, board, id);

    expect(publish.status).toBe(CONFLICT);
  });

  it('a file that no version names', async () => {
    const response = await uploadFile(CI, 'branch:unnamed-file', PAGE);

    expect(response.status).toBe(NOT_FOUND);
    expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_FILE' });
  });

  it('to publish a version that nobody created', async () => {
    const response = await publishVersion(CI, 'branch:main', toHash(PAGE));

    expect(response.status).toBe(NOT_FOUND);
    expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_VERSION' });
  });

  it.each([
    ['with no list of files', '{}'],
    ['with a hash that is no SHA-256', '{"files":{"web/iframe.html":"abc"}}'],
    ['that is no JSON', 'files'],
  ])('a manifest %s', async (_title, body) => {
    const response = await send(CI, `${toBoardPath('branch:main')}/versions`, {
      body,
      method: 'POST',
    });

    expect(response.status).toBe(BAD_REQUEST);
    expect(await response.json()).toStrictEqual({ error: 'INVALID_MANIFEST' });
  });

  it('a file over 25 MiB', async () => {
    const board = 'branch:large-file';
    const text = ' '.repeat(MAX_FILE_BYTES + 1);

    await createVersion(CI, board, { 'web/film.mp4': text });

    const response = await uploadFile(CI, board, text);

    expect(response.status).toBe(CONTENT_TOO_LARGE);
    expect(await response.json()).toStrictEqual({ error: 'FILE_TOO_LARGE' });
  });

  it('a manifest over 1 MiB', async () => {
    const response = await send(CI, `${toBoardPath('branch:main')}/versions`, {
      body: ' '.repeat(MAX_MANIFEST_BYTES + 1),
      method: 'POST',
    });

    expect(response.status).toBe(CONTENT_TOO_LARGE);
    expect(await response.json()).toStrictEqual({ error: 'MANIFEST_TOO_LARGE' });
  });
});

describe('lets', () => {
  it.each([
    ['a person', ALICE, ALICES_BOARD],
    ['CI', CI, 'branch:main'],
    ['CI', CI, BRANCH_BOARD],
  ])('%s publish to a board of theirs', async (_title, claims, board) => {
    const id = await uploadVersion(claims, board, { 'web/iframe.html': PAGE });

    expect(await readFile(board, id, 'web/iframe.html')).toBe(PAGE);
  });

  it.each([
    ['another person', BOB, ALICES_BOARD],
    ['a person', ALICE, 'branch:main'],
    ['a person', ALICE, BRANCH_BOARD],
    ['CI', CI, ALICES_BOARD],
  ])('%s create, fill and publish no version of a foreign board', async (_title, claims, board) => {
    const owner = board === ALICES_BOARD ? ALICE : CI;
    const { id } = await createVersion(owner, board, { 'web/iframe.html': PAGE });

    const responses = await Promise.all([
      requestVersion(claims, board, { 'web/iframe.html': PAGE }),
      uploadFile(claims, board, PAGE),
      publishVersion(claims, board, id),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([FORBIDDEN, FORBIDDEN, FORBIDDEN]);
  });

  // A board of the time before each branch had its own. It shows its last version until it goes.
  it('nobody publish to the live board of a person without a branch', async () => {
    const response = await requestVersion(ALICE, `live:${ALICE.sub}`, { 'web/iframe.html': PAGE });

    expect(response.status).toBe(FORBIDDEN);
  });

  it('no page in a browser publish in the name of its visitor', async () => {
    const response = await send(ALICE, `${toBoardPath(ALICES_BOARD)}/versions`, {
      body: JSON.stringify({ files: {} }),
      headers: { 'sec-fetch-site': 'same-origin' },
      method: 'POST',
    });

    expect(response.status).toBe(FORBIDDEN);
  });
});

it.each([
  'main',
  'branch:',
  'draft:menu',
  'live:alice@example.com',
  `live:${ALICE.sub}:feat/alice-adams`,
])(
  'knows no board %s, because a live board names its person by ID and its branch by hash',
  async (board) => {
    const response = await requestVersion(CI, board, { 'web/iframe.html': PAGE });

    expect(response.status).toBe(NOT_FOUND);
    expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_BOARD' });
  },
);

it('serves a file of a version with its type, for good', async () => {
  const id = await uploadVersion(CI, BRANCH_BOARD, { 'web/assets/main.js': SCRIPT });
  const response = await send(ALICE, toStoryUrl(BRANCH_BOARD, id, 'web/assets/main.js'));

  expect(response.status).toBe(OK);
  expect(response.headers.get('content-type')).toBe('text/javascript; charset=utf-8');
  expect(response.headers.get('cache-control')).toBe('private, max-age=31536000, immutable');
  expect(await response.text()).toBe(SCRIPT);
});

it('holds an empty file', async () => {
  const id = await uploadVersion(CI, BRANCH_BOARD, { 'web/empty.css': '' });
  const response = await send(ALICE, toStoryUrl(BRANCH_BOARD, id, 'web/empty.css'));

  expect(response.status).toBe(OK);
  expect(await response.text()).toBe('');
});

it('answers 404 for a file that the version does not hold', async () => {
  const id = await uploadVersion(CI, BRANCH_BOARD, { 'web/iframe.html': PAGE });
  const response = await send(ALICE, toStoryUrl(BRANCH_BOARD, id, 'admin/iframe.html'));

  expect(response.status).toBe(NOT_FOUND);
  expect(await response.json()).toStrictEqual({ error: 'UNKNOWN_FILE' });
});
