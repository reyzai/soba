import { evictDurableObject, reset, runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Visit } from './board-socket.ts';

import { ALICE, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import {
  COUNT_PATH,
  INVITE,
  INVITE_PATH,
  lockText,
  MAIN_BOARD,
  publishEdits,
  readEdits,
  readError,
  readLocks,
  readWelcomeEdits,
  requestEdit,
  saveInvite,
  TEXTS,
  toEnglish,
  uploadTexts,
} from './text-edit-request.ts';
import { PAGES_ORIGIN } from './worker-request.ts';

const OK = 200;
const BAD_REQUEST = 400;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const CONFLICT = 409;
const UNPROCESSABLE_CONTENT = 422;

const MAX_TEXT_LENGTH = 4000;
const TIME = '2026-05-04T09:30:00.000Z';
const A_MINUTE_LATER = '2026-05-04T09:31:00.000Z';
const AFTER_THE_LOCK = '2026-05-04T09:31:05.000Z';

const ALICE_AS_EDITOR = { id: ALICE.sub, name: ALICE.custom.name, photo: ALICE.custom.picture };
const BOB_AS_EDITOR = { id: BOB.sub, name: BOB.custom.name };

afterEach(async () => {
  vi.useRealTimers();
  // A deleted board cleans up once more at its alarm, and that would interrupt the uploads of the next test.
  await reset();
});

function setTime(now: string): void {
  vi.useFakeTimers({ now: new Date(now), toFake: ['Date'] });
}

async function openTogether(board: string): Promise<[Visit, Visit]> {
  await uploadTexts(board);

  const alice = await openBoard(ALICE, board);
  const bob = await openBoard(BOB, board);

  await alice.socket.read();

  return [alice, bob];
}

// Bob writes another text for the same place. His page has the edits as its next message.
async function openWithLaterText(board: string): Promise<Visit> {
  const bob = await openBoard(BOB, board);
  const lockId = await lockText(bob, []);

  await requestEdit(BOB, board, { body: { ...INVITE, lockId, texts: [toEnglish('Bring in')] } });

  return bob;
}

describe('the lock of a message', () => {
  it('goes to one person, and the others hear who holds it', async () => {
    const [alice, bob] = await openTogether('branch:lock');

    alice.socket.send({ isTakeover: false, message: INVITE, type: 'lock-text' });

    expect(await readLocks(bob)).toMatchObject([{ message: INVITE, participantId: alice.id }]);

    bob.socket.send({ isTakeover: false, message: INVITE, type: 'lock-text' });

    expect(await readLocks(bob)).toMatchObject([{ participantId: alice.id }]);

    bob.socket.send({
      isTakeover: false,
      message: { ...INVITE, key: 'count' },
      type: 'lock-text',
    });

    const locks = await readLocks(bob);

    expect(
      new Map(locks.map(({ message, participantId }) => [message.key, participantId])),
    ).toStrictEqual(
      new Map([
        ['count', bob.id],
        ['invite', alice.id],
      ]),
    );
  });

  it('is in the welcome, also after the board slept', async () => {
    const board = 'branch:lock-welcome';
    const [alice, bob] = await openTogether(board);

    await lockText(alice, [bob]);
    await evictDurableObject(env.BOARDS.getByName(board));

    const { textLocks } = await openBoard(BOB, board);

    expect(textLocks).toMatchObject([{ message: INVITE, participantId: alice.id }]);
  });

  it('ends when its person lets it go or leaves', async () => {
    const [alice, bob] = await openTogether('branch:unlock');

    await lockText(alice, [bob]);
    alice.socket.send({ type: 'unlock-text' });

    expect(await readLocks(bob)).toStrictEqual([]);

    await readLocks(alice);
    await lockText(alice, [bob]);
    alice.socket.close();
    await bob.socket.read();

    expect(await readLocks(bob)).toStrictEqual([]);
  });
});

describe('a lock of a person who pauses', () => {
  it('still saves a text that nobody took in the meantime', async () => {
    const board = 'branch:lock-pause';
    const [alice, bob] = await openTogether(board);

    setTime(TIME);

    const lockId = await lockText(alice, [bob]);

    setTime(AFTER_THE_LOCK);

    const response = await requestEdit(ALICE, board, {
      body: { ...INVITE, lockId, texts: [toEnglish('Ask')] },
    });

    expect(response.status).toBe(OK);
  });

  it('lives on with the next key', async () => {
    const [alice, bob] = await openTogether('branch:lock-pause-key');

    setTime(TIME);
    await lockText(alice, [bob]);
    setTime(AFTER_THE_LOCK);
    alice.socket.send({ type: 'keep-text-lock' });
    // The board reads the messages of a page in their order, so it has read the one above after this.
    alice.socket.send({ cursor: null, type: 'cursor' });
    await bob.socket.read();
    bob.socket.send({ isTakeover: false, message: INVITE, type: 'lock-text' });

    expect(await readLocks(bob)).toMatchObject([{ participantId: alice.id }]);
  });

  it('goes to the next page of the same person, as after a lost connection', async () => {
    const board = 'branch:lock-again';
    const [alice, bob] = await openTogether(board);

    await lockText(alice, [bob]);

    const next = await openBoard(ALICE, board);

    next.socket.send({ isTakeover: false, message: INVITE, type: 'lock-text' });

    const locks = await readLocks(next);

    expect(locks.map(({ participantId }) => participantId)).toStrictEqual([next.id]);
  });
});

describe('a lock that another person wants', () => {
  it('gives way after a minute without a key', async () => {
    const [alice, bob] = await openTogether('branch:lock-expiry');

    setTime(TIME);
    await lockText(alice, [bob]);
    setTime(A_MINUTE_LATER);
    bob.socket.send({ isTakeover: false, message: INVITE, type: 'lock-text' });

    expect(await readLocks(bob)).toStrictEqual([]);
    expect(await readLocks(bob)).toMatchObject([{ participantId: bob.id }]);
  });

  it('stays while its person types', async () => {
    const board = 'branch:lock-kept';
    const [alice, bob] = await openTogether(board);

    setTime(TIME);
    await lockText(alice, [bob]);
    setTime('2026-05-04T09:30:50.000Z');
    alice.socket.send({ type: 'keep-text-lock' });
    // The board reads the messages of a page in their order, so it has read the one above after this.
    alice.socket.send({ cursor: null, type: 'cursor' });
    await bob.socket.read();
    setTime(A_MINUTE_LATER);
    await runDurableObjectAlarm(env.BOARDS.getByName(board));

    const { textLocks } = await openBoard(BOB, board);

    expect(textLocks).toMatchObject([{ participantId: alice.id }]);
  });

  it('goes to a person who takes over, and the late text of the first one stays out', async () => {
    const board = 'branch:take-over';
    const [alice, bob] = await openTogether(board);
    const lockId = await lockText(alice, [bob]);

    await lockText(bob, [alice], { isTakeover: true });

    const response = await requestEdit(ALICE, board, {
      body: { ...INVITE, lockId, texts: [toEnglish('Ask')] },
    });

    expect(response.status).toBe(CONFLICT);
    expect(await readError(response)).toBe('LOCK_LOST');
  });
});

describe('a new text', () => {
  it('reaches each open page, and frees the message', async () => {
    const board = 'branch:save-text';
    const [alice, bob] = await openTogether(board);
    const lockId = await lockText(alice, [bob]);

    setTime(TIME);

    const response = await requestEdit(ALICE, board, {
      body: { ...INVITE, lockId, texts: [toEnglish('Ask')] },
    });

    expect(response.status).toBe(OK);

    expect(await readEdits(bob)).toMatchObject([
      {
        ...INVITE,
        file: 'apps/web/messages/en.json',
        from: 'Invite',
        locale: 'en',
        path: INVITE_PATH,
        people: [ALICE_AS_EDITOR],
        publication: null,
        savedAt: TIME,
        to: 'Ask',
      },
    ]);

    expect(await readLocks(bob)).toStrictEqual([]);
    expect(await readWelcomeEdits(board)).toHaveLength(1);
  });

  it('keeps the first text that it replaced, and the names of both people', async () => {
    const board = 'branch:save-twice';

    await uploadTexts(board);
    await saveInvite(board);

    const bob = await openWithLaterText(board);

    expect(await readEdits(bob)).toMatchObject([
      { from: 'Invite', people: [ALICE_AS_EDITOR, BOB_AS_EDITOR], to: 'Bring in' },
    ]);
  });

  it('goes when a person writes the original text again', async () => {
    const board = 'branch:save-original';

    await uploadTexts(board);
    await saveInvite(board);

    expect(await saveInvite(board, TEXTS.invite)).toStrictEqual([]);
  });
});

describe('the check of a new text', () => {
  it('refuses a text that changes the variables', async () => {
    const board = 'branch:lost-variable';
    const [alice, bob] = await openTogether(board);
    const message = { ...INVITE, key: 'count' };
    const lockId = await lockText(alice, [bob], { message });

    const responses = await Promise.all(
      ['Invites', '{count} of {total} invites', '{count} invite {'].map(async (text) =>
        requestEdit(ALICE, board, {
          body: { ...message, lockId, texts: [{ locale: 'en', path: COUNT_PATH, text }] },
        }),
      ),
    );

    expect(responses.map(({ status }) => status)).toStrictEqual([
      UNPROCESSABLE_CONTENT,
      UNPROCESSABLE_CONTENT,
      UNPROCESSABLE_CONTENT,
    ]);
  });

  it('refuses a catalog with the name of a member that every object has', async () => {
    const board = 'branch:object-member';
    const [alice, bob] = await openTogether(board);
    const message = { ...INVITE, catalog: 'constructor' };
    const lockId = await lockText(alice, [bob], { message });

    const response = await requestEdit(ALICE, board, {
      body: { ...message, lockId, texts: [toEnglish('Ask')] },
    });

    expect(response.status).toBe(NOT_FOUND);
  });

  it('refuses a place that the messages of the version do not have', async () => {
    const board = 'branch:unknown-text';
    const [alice, bob] = await openTogether(board);
    const lockId = await lockText(alice, [bob]);

    const response = await requestEdit(ALICE, board, {
      body: {
        ...INVITE,
        lockId,
        texts: [toEnglish('Ask'), { locale: 'en', path: ['scripts', 'postinstall'], text: 'rm' }],
      },
    });

    expect(response.status).toBe(NOT_FOUND);
    expect(await readError(response)).toBe('UNKNOWN_TEXT');
    // Nothing of the request stays.
    expect(await readWelcomeEdits(board)).toStrictEqual([]);
  });

  it.each([
    ['no text', []],
    ['an empty text', [toEnglish(' ')]],
    ['a text that is too long', [toEnglish('a'.repeat(MAX_TEXT_LENGTH + 1))]],
  ])('refuses %s', async (_case, texts) => {
    const board = 'branch:invalid-text';

    await uploadTexts(board);

    const response = await requestEdit(ALICE, board, { body: { ...INVITE, lockId: 'a', texts } });

    expect(response.status).toBe(BAD_REQUEST);
  });

  it('takes a text from a person on the board, and never from a page of a story, a tool or CI', async () => {
    const board = 'branch:untrusted-page';
    const [alice, bob] = await openTogether(board);
    const lockId = await lockText(alice, [bob]);
    const body = { ...INVITE, lockId, texts: [toEnglish('Ask')] };
    const pageHeaders = { origin: PAGES_ORIGIN, 'sec-fetch-site': 'same-site' };

    const responses = await Promise.all([
      requestEdit(ALICE, board, { body, headers: pageHeaders }),
      requestEdit(ALICE, board, { body, headers: {} }),
      requestEdit(CI, board, { body, headers: {} }),
      requestEdit(ALICE, board, { body: { ids: [1] }, headers: pageHeaders, path: '/publish' }),
      requestEdit(ALICE, board, { headers: pageHeaders, method: 'DELETE', path: '/1' }),
    ]);

    expect(responses.map(({ status }) => status)).toStrictEqual([
      FORBIDDEN,
      FORBIDDEN,
      FORBIDDEN,
      FORBIDDEN,
      FORBIDDEN,
    ]);

    // The number of a lock helps nobody but its person.
    const bobsResponse = await requestEdit(BOB, board, { body });

    expect(bobsResponse.status).toBe(CONFLICT);
  });
});

describe('a published text', () => {
  it('is only on the main board, because the pull request takes its texts from there', async () => {
    const board = 'branch:publish-elsewhere';

    await uploadTexts(board);

    const [edit] = await saveInvite(board);

    const response = await requestEdit(ALICE, board, {
      body: { ids: [edit?.id] },
      path: '/publish',
    });

    expect(response.status).toBe(FORBIDDEN);
    expect(await readWelcomeEdits(board)).toMatchObject([{ publication: null }]);
  });

  it('waits, and names who published it', async () => {
    const board = MAIN_BOARD;

    await uploadTexts(board);

    const [edit] = await saveInvite(board);
    const bob = await openBoard(BOB, board);

    setTime(TIME);
    await requestEdit(BOB, board, { body: { ids: [edit?.id] }, path: '/publish' });

    expect(await readEdits(bob)).toMatchObject([
      { publication: { at: TIME, person: BOB_AS_EDITOR }, to: 'Ask' },
    ]);
  });

  it('stays until somebody publishes a later one, which takes its names', async () => {
    const board = MAIN_BOARD;

    await uploadTexts(board);
    await publishEdits(await saveInvite(board));

    const bob = await openWithLaterText(board);

    const edits = await readEdits(bob);

    expect(edits.map(({ publication, to }) => [to, publication !== null])).toStrictEqual([
      ['Ask', true],
      ['Bring in', false],
    ]);

    await readLocks(bob);
    await requestEdit(BOB, board, { body: { ids: [edits[1]?.id] }, path: '/publish' });

    expect(await readEdits(bob)).toMatchObject([
      { from: 'Invite', people: [ALICE_AS_EDITOR, BOB_AS_EDITOR], to: 'Bring in' },
    ]);
  });

  it('goes when somebody publishes the original text', async () => {
    const board = MAIN_BOARD;

    await uploadTexts(board);
    await publishEdits(await saveInvite(board));

    const edits = await saveInvite(board, TEXTS.invite);

    expect(edits.map(({ to }) => to)).toStrictEqual(['Ask', 'Invite']);

    await publishEdits(edits);

    expect(await readWelcomeEdits(board)).toStrictEqual([]);
  });
});

describe('the end of a new text', () => {
  it('comes when a person drops it', async () => {
    const board = 'branch:drop-text';

    await uploadTexts(board);

    const [edit] = await saveInvite(board);
    const bob = await openBoard(BOB, board);

    const response = await requestEdit(BOB, board, {
      method: 'DELETE',
      path: `/${String(edit?.id)}`,
    });

    expect(response.status).toBe(OK);
    expect(await readEdits(bob)).toStrictEqual([]);
  });

  it('comes when a version holds it, and a later text for the same place stays', async () => {
    const board = MAIN_BOARD;

    await uploadTexts(board);

    const [edit] = await saveInvite(board);

    await requestEdit(ALICE, board, { body: { ids: [edit?.id] }, path: '/publish' });
    await saveInvite(board, 'Bring in');

    const bob = await openBoard(BOB, board);

    await uploadTexts(board, { ...TEXTS, invite: 'Ask' });
    // The new version.
    await bob.socket.read();

    // The later text now replaces the one that arrived.
    expect(await readEdits(bob)).toMatchObject([
      { from: 'Ask', publication: null, to: 'Bring in' },
    ]);
  });
});

it('deletes the texts with the board', async () => {
  const board = 'branch:deleted-texts';

  await uploadTexts(board);
  await saveInvite(board);
  await env.BOARDS.getByName(board).delete();

  expect(await readWelcomeEdits(board)).toStrictEqual([]);
});
