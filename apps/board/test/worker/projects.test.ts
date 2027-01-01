import type { JWTPayload } from 'jose';

import { runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { z } from 'zod';

import { THREAD_PAGE } from '#server/thread.ts';

import { ALICE, ALICES_BOARD, BOB, CI } from './access-token.ts';
import {
  deleteProjectBoard,
  findProject,
  listProjects,
  publishPage,
  publishToProject,
  removeProject,
  requestProjectVersion,
  toProject,
} from './project-request.ts';
import { readError } from './text-edit-request.ts';
import { createThread, toThreadsPath } from './thread-request.ts';
import { requireOk, toBoardPath, toHash, toStoryUrl, uploadVersion } from './upload.ts';
import { send } from './worker-request.ts';

const CREATED = 201;
const NO_CONTENT = 204;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;

const PAGE = { 'web/iframe.html': 'page' };

const LONGEST_NAME = 60;

const VERSION = z.object({ id: z.string() });
const BOARD_PAGE = { 'sec-fetch-site': 'same-origin' };

// The request of a CI from before the projects.
async function deleteWithoutProject(board: string): Promise<Response> {
  return send(CI, toBoardPath(board), { method: 'DELETE' });
}

async function listComments(board: string): Promise<readonly string[]> {
  const response = await send(BOB, toThreadsPath(board));
  const { threads } = THREAD_PAGE.parse(await response.json());

  return threads.flatMap(({ comments }) => comments.map(({ text }) => text));
}

async function linkRepository(
  project: string,
  repository: string,
  claims: JWTPayload = ALICE,
): Promise<Response> {
  return send(claims, `/api/projects/${project}/repositories`, {
    body: JSON.stringify({ repository }),
    method: 'POST',
  });
}

async function readAvailability(
  id: string,
  claims: JWTPayload = BOB,
  headers: Readonly<Record<string, string>> = BOARD_PAGE,
): Promise<Response> {
  return send(claims, `/api/projects/${id}/availability`, { headers });
}

afterEach(() => {
  vi.restoreAllMocks();
});

it('makes a project with the first publish of its ID', async () => {
  const project = toProject('press-kit', { name: 'Press kit', symbol: 'newspaper' });

  await requireOk(await publishToProject({ files: PAGE, project }));

  const { publishedAt, ...listed } = (await findProject('press-kit')) ?? {};

  expect(publishedAt).not.toBeNull();

  expect(listed).toStrictEqual({
    endedAt: null,
    firstBoard: 'press-kit:branch:main',
    id: 'press-kit',
    isDefault: false,
    name: 'Press kit',
    openCommentCount: 0,
    publishCommand: 'npx -y @reyzai/soba@latest share',
    symbol: 'newspaper',
  });
});

it('lists no project of an upload that nobody published', async () => {
  await requireOk(await requestProjectVersion({ project: toProject('unpublished') }));

  expect(await findProject('unpublished')).toBeUndefined();
});

it('takes a new project with a free ID, and with no ID that a project has', async () => {
  await requireOk(await publishToProject({ files: PAGE, project: toProject('listed') }));

  // The files never arrive, so the first publish fails after it took the ID.
  const project = toProject('failed-first');
  const board = toBoardPath('failed-first:branch:main');
  const created = await requestProjectVersion({ files: PAGE, project });
  const { id: version } = VERSION.parse(await created.json());

  const failed = await send(CI, `${board}/versions/${version}/publish`, {
    body: JSON.stringify({ project, repositories: [toHash('failed-first')] }),
    method: 'POST',
  });

  expect(await readError(failed)).toBe('FILES_MISSING');
  expect(await findProject('failed-first')).toBeUndefined();

  const answers = await Promise.all(
    ['free', 'listed', 'failed-first', 'shop'].map(async (id) => {
      const response = await readAvailability(id);

      return response.json();
    }),
  );

  const taken = { refusal: 'PROJECT_EXISTS' };

  expect(answers).toStrictEqual([{ refusal: null }, taken, taken, taken]);
});

it('tells the availability of an ID only to a person on the page of the board', async () => {
  const ci = await readAvailability('free', CI);
  const tool = await send(ALICE, '/api/projects/free/availability');
  const page = await readAvailability('free', ALICE, { 'sec-fetch-site': 'same-site' });
  const wrong = await readAvailability('live');

  expect(ci.status).toBe(FORBIDDEN);
  expect(tool.status).toBe(FORBIDDEN);
  expect(page.status).toBe(FORBIDDEN);
  expect(wrong.status).toBe(BAD_REQUEST);
});

it('keeps the boards and the comments of one branch in two projects apart', async () => {
  const shop = 'branch:main';
  const admin = 'admin:branch:main';

  await uploadVersion(CI, shop, { 'web/iframe.html': 'shop' });

  await requireOk(
    await publishToProject({ files: { 'web/iframe.html': 'admin' }, project: toProject('admin') }),
  );

  await createThread(shop, 'On the shop');
  await createThread(admin, 'On the admin');

  expect(await listComments(shop)).toStrictEqual(['On the shop']);
  expect(await listComments(admin)).toStrictEqual(['On the admin']);
});

it('serves the pages of a project under a path with no encoded slash', async () => {
  const board = 'paths:branch:feat/menu';
  const id = await publishPage(board, 'menu');
  const address = toStoryUrl(board, id, 'web/iframe.html');
  const response = await send(ALICE, address);

  expect(address).not.toContain('%2F');
  expect(await response.text()).toBe('menu');
});

it('compares a branch with the default branch of its own project', async () => {
  const project = toProject('trunk', { defaultBranch: 'trunk' });
  const board = 'trunk:branch:trunk';

  await requireOk(await publishToProject({ board, files: PAGE, project }));

  const version = await publishPage('trunk:branch:feat/menu', 'menu');

  const response = await send(
    BOB,
    `${toBoardPath('trunk:branch:feat/menu')}/versions/${version}/baseline`,
  );

  expect(await response.json()).toMatchObject({ baseline: { board } });
});

it('lets a person publish to their own live board of a project, and nobody else', async () => {
  const board = `live-boards:${ALICES_BOARD}`;
  const project = toProject('live-boards');
  const own = await publishToProject({ board, claims: ALICE, files: PAGE, project });
  const other = await publishToProject({ board, claims: BOB, files: PAGE, project });

  expect(own.status).toBe(NO_CONTENT);
  expect(other.status).toBe(FORBIDDEN);
});

it('makes no project with the token of a person on the board of a branch', async () => {
  const project = toProject('by-person');
  const upload = await requestProjectVersion({ claims: ALICE, project });

  const publish = await send(ALICE, `${toBoardPath('by-person:branch:main')}/versions/1/publish`, {
    body: JSON.stringify({ project, repositories: [toHash('by-person')] }),
    method: 'POST',
  });

  expect(upload.status).toBe(FORBIDDEN);
  expect(publish.status).toBe(FORBIDDEN);

  await requireOk(
    await publishToProject({
      files: PAGE,
      project: toProject('by-person', { name: 'By CI' }),
      repositories: [toHash('another')],
    }),
  );

  expect(await findProject('by-person')).toMatchObject({ name: 'By CI' });
});

it.each([
  ['a path part', '..:branch:main'],
  ['a slash', 'a/b:branch:main'],
  ['a capital', 'Shop:branch:main'],
  ['a letter of another alphabet', 'ѕһор:branch:main'],
  ['two projects', 'one:two:branch:main'],
  ['a reserved word', 'live:branch:main'],
])('knows no board of a project with %s in its ID', async (_title, board) => {
  const response = await send(BOB, toThreadsPath(board));

  expect(response.status).toBe(NOT_FOUND);
});

it('refuses a second repository with the same ID, before its files and at the publish', async () => {
  const project = toProject('claimed');

  await requireOk(await publishToProject({ files: PAGE, project }));

  const second = await publishToProject({ project, repositories: [toHash('other')] });

  expect(second.status).toBe(CONFLICT);
  expect(await readError(second)).toBe('OTHER_REPOSITORY');
});

it('takes one of two repositories that publish a new ID at the same time', async () => {
  const project = toProject('raced');

  const responses = await Promise.all(
    ['one', 'two', 'three'].map(async (repository) =>
      publishToProject({ files: PAGE, project, repositories: [toHash(repository)] }),
    ),
  );

  const published = responses.filter(({ status }) => status === NO_CONTENT);
  const refused = responses.filter(({ status }) => status === CONFLICT);

  expect([published.length, refused.length]).toStrictEqual([1, 2]);
});

it('takes a clone that has the first repository as another remote', async () => {
  const project = toProject('forked');

  await requireOk(await publishToProject({ files: PAGE, project }));

  const fork = await publishToProject({
    files: PAGE,
    project,
    repositories: [toHash('fork'), toHash('forked')],
  });

  expect(fork.status).toBe(NO_CONTENT);
});

it('refuses a fork by itself, also after a clone with both remotes published', async () => {
  const project = toProject('fork-alone');

  await requireOk(await publishToProject({ files: PAGE, project }));
  await publishToProject({ project, repositories: [toHash('fork'), toHash('fork-alone')] });

  const fork = await publishToProject({ project, repositories: [toHash('fork')] });

  expect(await readError(fork)).toBe('OTHER_REPOSITORY');
});

it('takes a moved repository after a person linked its new address', async () => {
  const project = toProject('moved');

  await requireOk(await publishToProject({ files: PAGE, project }));

  const linked = await linkRepository('moved', toHash('new address'));
  const linkedAgain = await linkRepository('moved', toHash('new address'));

  const moved = await publishToProject({
    files: PAGE,
    project,
    repositories: [toHash('new address')],
  });

  const before = await publishToProject({ files: PAGE, project });

  expect(linked.status).toBe(CREATED);
  // It was linked already.
  expect(linkedAgain.status).toBe(NO_CONTENT);
  expect(moved.status).toBe(NO_CONTENT);
  expect(before.status).toBe(NO_CONTENT);
});

it('lets no service token and no page link a repository', async () => {
  await requireOk(await publishToProject({ files: PAGE, project: toProject('guarded') }));

  const ci = await linkRepository('guarded', toHash('other'), CI);

  const page = await send(ALICE, '/api/projects/guarded/repositories', {
    body: JSON.stringify({ repository: toHash('other') }),
    headers: { origin: 'https://design.example.com', 'sec-fetch-site': 'same-origin' },
    method: 'POST',
  });

  const unknown = await linkRepository('nobody', toHash('other'));

  expect(ci.status).toBe(FORBIDDEN);
  expect(page.status).toBe(FORBIDDEN);
  expect(unknown.status).toBe(NOT_FOUND);
});

it('shows no repository to anybody', async () => {
  await requireOk(await publishToProject({ files: PAGE, project: toProject('quiet') }));

  const response = await send(BOB, '/api/projects');

  expect(await response.text()).not.toContain(toHash('quiet'));
});

it('takes a publish without a project into the default project', async () => {
  await uploadVersion(CI, 'branch:old-client', PAGE);

  const { id, isDefault, name } = (await findProject('shop')) ?? {};

  expect({ id, isDefault, name }).toStrictEqual({
    id: 'shop',
    isDefault: true,
    name: 'Shop design',
  });
});

it('gives the default project no second set of boards under its ID', async () => {
  const prefixed = await publishToProject({
    board: 'shop:branch:main',
    project: toProject('shop'),
  });

  const other = await publishToProject({ board: 'branch:main', project: toProject('admin') });

  expect(await readError(prefixed)).toBe('WRONG_PROJECT');
  expect(await readError(other)).toBe('WRONG_PROJECT');
});

it('refuses a board of a project from a client that names no project', async () => {
  const response = await send(CI, `${toBoardPath('nameless:branch:main')}/versions`, {
    body: JSON.stringify({ files: {} }),
    method: 'POST',
  });

  expect(response.status).toBe(BAD_REQUEST);
  expect(await readError(response)).toBe('PROJECT_REQUIRED');
});

it('takes no direction, no invisible sign and no long text into the name', async () => {
  const word = 'a'.repeat(LONGEST_NAME);
  const name = `\u202Etik\u200B sserP\n${word}`;

  await requireOk(await publishToProject({ files: PAGE, project: toProject('named', { name }) }));

  const { name: listed = '' } = (await findProject('named')) ?? {};

  expect(listed).toBe(`tik sserP ${word}`.slice(0, LONGEST_NAME));
});

it('takes a new name from the default branch, and not from the live board of a person', async () => {
  const id = 'renamed';
  const board = `renamed:${ALICES_BOARD}`;

  await requireOk(await publishToProject({ files: PAGE, project: toProject(id, { name: 'One' }) }));

  await requireOk(
    await publishToProject({
      board,
      claims: ALICE,
      files: PAGE,
      project: toProject(id, { name: 'Draft' }),
    }),
  );

  expect(await findProject(id)).toMatchObject({ name: 'One' });

  await requireOk(await publishToProject({ files: PAGE, project: toProject(id, { name: 'Two' }) }));

  expect(await findProject(id)).toMatchObject({ name: 'Two' });
});

describe('Only the default branch that the project has changes it', () => {
  const OTHER = { defaultBranch: 'feat/menu', name: 'Other', symbol: 'flame' };

  it('and not a branch that calls itself the default one', async () => {
    const project = toProject('self-named', { name: 'One' });
    const board = 'self-named:branch:feat/menu';

    await requireOk(await publishToProject({ files: PAGE, project }));

    await requireOk(
      await publishToProject({ board, files: PAGE, project: toProject('self-named', OTHER) }),
    );

    expect(await findProject('self-named')).toMatchObject({
      firstBoard: 'self-named:branch:main',
      name: 'One',
      symbol: null,
    });
  });

  it.each([
    ['a branch', 'feat/menu', 'branch:feat/menu', CI],
    ['a live board', 'main', ALICES_BOARD, ALICE],
  ])('and not %s, also while the default branch has no board', async (...options) => {
    const [title, defaultBranch, board, claims] = options;
    const id = title.replaceAll(' ', '-');
    const project = toProject(id, { ...OTHER, defaultBranch });

    await requireOk(await publishToProject({ files: PAGE, project: toProject(id) }));
    await requireOk(await deleteProjectBoard({ project }));

    await requireOk(
      await publishToProject({ board: `${id}:${board}`, claims, files: PAGE, project }),
    );

    expect(await findProject(id)).toMatchObject({ firstBoard: `${id}:branch:main`, name: id });
  });

  it.each([
    ['live-first', 'live board of a person', ALICES_BOARD, ALICE],
    ['feature-first', 'branch', 'branch:feat/menu', CI],
  ])('and %s gets it from CI, not from the first %s', async (...options) => {
    const [id, , board, claims] = options;
    const first = toProject(id, { defaultBranch: 'wrong', name: 'First' });

    await requireOk(
      await publishToProject({ board: `${id}:${board}`, claims, files: PAGE, project: first }),
    );

    expect(await findProject(id)).toMatchObject({ firstBoard: `${id}:branch:main` });

    await requireOk(
      await publishToProject({
        board: `${id}:branch:trunk`,
        files: PAGE,
        project: toProject(id, { defaultBranch: 'trunk', name: 'Second' }),
      }),
    );

    expect(await findProject(id)).toMatchObject({
      firstBoard: `${id}:branch:trunk`,
      name: 'Second',
    });
  });

  it('which is how a team changes its default branch, or corrects a wrong one', async () => {
    const board = 'switched:branch:master';
    const project = toProject('switched', { defaultBranch: 'master' });
    const changed = toProject('switched', { defaultBranch: 'main', name: 'Switched' });

    await requireOk(await publishToProject({ board, files: PAGE, project }));
    await requireOk(await publishToProject({ board, files: PAGE, project: changed }));

    expect(await findProject('switched')).toMatchObject({
      firstBoard: 'switched:branch:main',
      name: 'Switched',
    });
  });
});

it('counts the open comments on all boards of a project', async () => {
  const project = toProject('counted');
  const boards = ['counted:branch:main', 'counted:branch:feat/menu'];

  await Promise.all(boards.map(async (board) => publishToProject({ board, files: PAGE, project })));
  await Promise.all(boards.map(async (board) => createThread(board)));

  const resolved = await createThread('counted:branch:main', 'Done');

  await requireOk(
    await send(ALICE, `${toThreadsPath('counted:branch:main')}/${String(resolved.id)}`, {
      body: JSON.stringify({ status: 'resolved' }),
      method: 'PATCH',
    }),
  );

  await Promise.all(
    boards.map(async (board) => runDurableObjectAlarm(env.BOARDS.getByName(board))),
  );

  expect(await findProject('counted')).toMatchObject({ openCommentCount: 2 });
});

it('keeps a project whose boards are gone, until a person removes it', async () => {
  const board = 'ended:branch:main';

  await requireOk(await publishToProject({ files: PAGE, project: toProject('ended') }));
  await createThread(board);
  await requireOk(await deleteProjectBoard({ project: toProject('ended') }));

  const { endedAt, ...ended } = (await findProject('ended')) ?? {};

  expect(endedAt).not.toBeNull();
  expect(ended).toMatchObject({ openCommentCount: 0, publishedAt: null });

  const removed = await removeProject('ended');
  const stored = await env.STORIES.list();

  expect(removed.status).toBe(NO_CONTENT);
  expect(await findProject('ended')).toBeUndefined();
  expect(stored.objects.filter(({ key }) => /ended[:/]|\/ended$/u.test(key))).toStrictEqual([]);
});

it('removes no project that has a board', async () => {
  await requireOk(await publishToProject({ files: PAGE, project: toProject('busy') }));

  const response = await removeProject('busy');

  expect(response.status).toBe(CONFLICT);
  expect(await readError(response)).toBe('PROJECT_HAS_BOARDS');
  expect(await findProject('busy')).toBeDefined();
});

it('lets only a person at the page remove a project', async () => {
  const project = toProject('kept');

  await requireOk(await publishToProject({ files: PAGE, project }));
  await requireOk(await deleteProjectBoard({ project }));

  const ci = await removeProject('kept', CI);
  const tool = await send(ALICE, '/api/projects/kept', { method: 'DELETE' });

  expect(ci.status).toBe(FORBIDDEN);
  expect(tool.status).toBe(FORBIDDEN);
});

it('makes the project anew when a person removed it during the upload', async () => {
  const project = toProject('meanwhile');

  await requireOk(await publishToProject({ files: PAGE, project }));
  await requireOk(await deleteProjectBoard({ project }));

  const published = await publishToProject({
    runBeforePublish: async () => requireOk(await removeProject('meanwhile')),
    files: PAGE,
    project,
  });

  const other = await publishToProject({ project, repositories: [toHash('other')] });

  expect(published.status).toBe(NO_CONTENT);
  expect(await findProject('meanwhile')).toMatchObject({ name: 'meanwhile' });
  expect(await readError(other)).toBe('OTHER_REPOSITORY');
});

it('keeps the project when a removal comes right after the publish', async () => {
  const project = toProject('in-time');

  await requireOk(await publishToProject({ files: PAGE, project }));
  await requireOk(await deleteProjectBoard({ project }));
  await requireOk(await publishToProject({ files: PAGE, project }));

  const removed = await removeProject('in-time');
  const other = await publishToProject({ project, repositories: [toHash('other')] });

  expect(await readError(removed)).toBe('PROJECT_HAS_BOARDS');
  expect(await readError(other)).toBe('OTHER_REPOSITORY');
});

describe('CI deletes a board of a server with several projects', () => {
  const board = 'branch:feat/login';
  const project = toProject('shop');

  beforeAll(async () => {
    await requireOk(await publishToProject({ files: PAGE, project: toProject('second') }));
    await requireOk(await publishToProject({ board, files: PAGE, project }));
    await createThread(board, 'Keep me');
  });

  it('but not without its project', async () => {
    const response = await deleteWithoutProject(board);

    expect(await readError(response)).toBe('PROJECT_REQUIRED');
    expect(await listComments(board)).toStrictEqual(['Keep me']);
  });

  it.each([
    ['with another project', 'WRONG_PROJECT', { project: toProject('second') }],
    ['from another repository', 'OTHER_REPOSITORY', { project, repositories: [toHash('second')] }],
  ])('but not %s', async (_title, error, sender) => {
    const response = await deleteProjectBoard({ board, ...sender });

    expect(await readError(response)).toBe(error);
    expect(await listComments(board)).toStrictEqual(['Keep me']);
  });

  it('with the project and the repository of the board', async () => {
    const response = await deleteProjectBoard({ board, project });

    expect(response.status).toBe(NO_CONTENT);
    expect(await listComments(board)).toStrictEqual([]);
  });
});

// The page of a board names no project, and a live board belongs to its person in each one.
it('lets a person delete their own live board without its project', async () => {
  const project = toProject('live-work');
  const board = `live-work:${ALICES_BOARD}`;

  await requireOk(await publishToProject({ board, claims: ALICE, files: PAGE, project }));
  await createThread(board, 'Delete me');

  const response = await send(ALICE, toBoardPath(board), { method: 'DELETE' });

  expect(response.status).toBe(NO_CONTENT);
  expect(await listComments(board)).toStrictEqual([]);
});

// Cloudflare takes one write of a key in a second, and every publish comes past this one.
it('writes the default project once, however often somebody publishes', async () => {
  await requireOk(await publishToProject({ files: PAGE, project: toProject('writer') }));

  const put = vi.spyOn(env.STORIES, 'put');

  await requireOk(await publishToProject({ files: PAGE, project: toProject('next-writer') }));

  const keys = put.mock.calls.map(([key]) => key);

  expect(keys).toContain('projects/next-writer');
  expect(keys).not.toContain('default-project');
});

it('takes an ID again after its project was removed, also from another repository', async () => {
  const project = toProject('again');

  await requireOk(await publishToProject({ files: PAGE, project }));
  await requireOk(await deleteProjectBoard({ project }));
  await requireOk(await removeProject('again'));

  const response = await publishToProject({
    files: PAGE,
    project,
    repositories: [toHash('another')],
  });

  expect(response.status).toBe(NO_CONTENT);
});

it('counts the comments of a board from before the counts', async () => {
  await uploadVersion(CI, 'branch:before', PAGE);
  await createThread('branch:before');
  await env.STORIES.delete('open-threads/branch:before');

  // The first list wakes the board, and a later one has its count.
  await listProjects();

  await vi.waitFor(async () => {
    const { openCommentCount = 0 } = (await findProject('shop')) ?? {};

    expect(openCommentCount).toBeGreaterThan(0);
  });
});
