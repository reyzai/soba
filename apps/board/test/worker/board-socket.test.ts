import { evictDurableObject, runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { Frame, Visit } from './board-socket.ts';

import { ALICE, BOB, CI } from './access-token.ts';
import { openBoard, requestSocket } from './board-socket.ts';
import { uploadVersion } from './upload.ts';
import { BOARD_ORIGIN } from './worker-request.ts';

const FORBIDDEN = 403;
const UPGRADE_REQUIRED = 426;
const GOING_AWAY = 1001;
const MESSAGE_TOO_BIG = 1009;
const UNAUTHORIZED = 3000;

const SNAPSHOT_BYTES = 900_000;
const MAX_MESSAGE_LENGTH = 8192;
const MAX_MIRROR_FRAME_BYTES = 4_194_304;

const TEN_SECONDS_MS = 10_000;
const FIVE_MINUTES_MS = 300_000;

// The tokens of the tests hold for one hour.
const TWO_HOURS_MS = 7_200_000;
const HALF_AN_HOUR_MS = 1_800_000;

const CAROL = { email: 'carol@example.com', sub: 'c4d1f0de-0000-4000-8000-000000000003' };

afterEach(() => {
  vi.useRealTimers();
});

// The runtime stamps each ping with the real clock. So a test opens its pages in the past.
function goBack(duration: number): void {
  vi.useFakeTimers({ now: Date.now() - duration, toFake: ['Date'] });
}

// Opens the board for each person in turn, and reads past the arrivals.
async function openTogether(board: string): Promise<[Visit, Visit, Visit]> {
  const alice = await openBoard(ALICE, board);
  const bob = await openBoard(BOB, board);

  await alice.socket.read();

  const carol = await openBoard(CAROL, board);

  await alice.socket.read();
  await bob.socket.read();

  return [alice, bob, carol];
}

async function follow(follower: Visit, followed: Visit): Promise<void> {
  follower.socket.send({ id: followed.id, type: 'follow' });
  await follower.socket.read();
  await followed.socket.read();
}

describe('who is here', () => {
  it('welcomes a person with everyone on the board, themselves too, and its version', async () => {
    const board = 'branch:welcome';
    const version = await uploadVersion(CI, board, { 'web/iframe.html': 'one' });
    const alice = await openBoard(ALICE, board);

    alice.socket.send({ place: 'web/overview', type: 'look' });

    const carol = await openBoard(CAROL, board);

    expect(alice).toMatchObject({
      participants: [{ id: alice.id, place: null }],
      version,
    });

    expect(carol.participants).toHaveLength(2);

    expect(carol.participants).toContainEqual(
      expect.objectContaining({ id: carol.id, name: 'carol' }),
    );

    expect(carol.participants).toContainEqual({
      color: 'hsl(273 70% 45%)',
      id: alice.id,
      name: 'Alice Adams',
      personId: ALICE.sub,
      photo: 'https://photos.example/alice.jpg',
      place: 'web/overview',
    });
  });

  it('tells the others who joins, by the name in the token or else by the email', async () => {
    const alice = await openBoard(ALICE, 'branch:join');
    const carol = await openBoard(CAROL, 'branch:join');

    expect(await alice.socket.read()).toMatchObject({
      participant: { id: carol.id, name: 'carol', place: null },
      type: 'joined',
    });
  });

  it('tells the others who leaves', async () => {
    const [alice, bob, carol] = await openTogether('branch:leave');

    carol.socket.close();

    expect(await alice.socket.read()).toStrictEqual({ id: carol.id, type: 'left' });
    expect(await bob.socket.read()).toStrictEqual({ id: carol.id, type: 'left' });
  });

  it('tells the others where a person looks and points', async () => {
    const [alice, bob] = await openTogether('branch:cursor');
    const cursor = { screen: 'web/overview', x: 12.5, y: 40 };

    alice.socket.send({ place: 'web/overview', type: 'look' });
    alice.socket.send({ cursor, type: 'cursor' });

    expect(await bob.socket.read()).toStrictEqual({
      id: alice.id,
      place: 'web/overview',
      type: 'looked',
    });

    expect(await bob.socket.read()).toStrictEqual({ cursor, id: alice.id, type: 'cursor' });
  });
});

describe('a page that stays open', () => {
  it('leaves the board when it falls silent, and stays while it answers', async () => {
    const board = 'branch:silent';

    goBack(FIVE_MINUTES_MS);

    const [alice, bob, carol] = await openTogether(board);

    vi.useRealTimers();
    alice.socket.sendFrame('ping');

    expect(await alice.socket.read()).toBe('pong');

    await runDurableObjectAlarm(env.BOARDS.getByName(board));

    expect(await bob.socket.waitForClose()).toBe(GOING_AWAY);
    expect(await carol.socket.waitForClose()).toBe(GOING_AWAY);

    const next = await openBoard(BOB, board);

    expect(next.participants.map(({ id }) => id).toSorted()).toStrictEqual(
      [alice.id, next.id].toSorted(),
    );
  });

  it('leaves the board when its Access token expires, although it answers', async () => {
    const board = 'branch:expired-token';

    goBack(TWO_HOURS_MS);

    const alice = await openBoard(ALICE, board);

    vi.useRealTimers();
    alice.socket.sendFrame('ping');
    await alice.socket.read();
    await runDurableObjectAlarm(env.BOARDS.getByName(board));

    expect(await alice.socket.waitForClose()).toBe(UNAUTHORIZED);
  });
});

// The next frame, or the code of the close when it comes first.
async function readOrClose({ socket }: Visit): Promise<Frame | number> {
  return Promise.race([socket.read(), socket.waitForClose()]);
}

async function openWithExpiredAlice(board: string): Promise<[Visit, Visit]> {
  goBack(TWO_HOURS_MS);

  const alice = await openBoard(ALICE, board);

  vi.setSystemTime(Date.now() + HALF_AN_HOUR_MS);

  const bob = await openBoard(BOB, board);

  await alice.socket.read();
  vi.setSystemTime(Date.now() + HALF_AN_HOUR_MS);

  return [alice, bob];
}

describe('a page whose Access token expired', () => {
  it('sends nothing more to the others', async () => {
    const [alice, bob] = await openWithExpiredAlice('branch:expired-sender');

    alice.socket.send({ place: 'web/overview', type: 'look' });

    expect(await bob.socket.read()).toStrictEqual({ id: alice.id, type: 'left' });
    expect(await alice.socket.waitForClose()).toBe(UNAUTHORIZED);
  });

  it('gets no message of another person', async () => {
    const [alice, bob] = await openWithExpiredAlice('branch:expired-reader');

    bob.socket.send({ place: 'web/overview', type: 'look' });

    expect(await readOrClose(alice)).toBe(UNAUTHORIZED);
  });

  it('gets no new version', async () => {
    const board = 'branch:expired-before-publish';
    const [alice] = await openWithExpiredAlice(board);

    await uploadVersion(CI, board, { 'web/iframe.html': 'one' });

    expect(await readOrClose(alice)).toBe(UNAUTHORIZED);
  });
});

describe('follow', () => {
  it('sends the mirror events of a person to the followers only', async () => {
    const [alice, bob, carol] = await openTogether('branch:mirror');
    const snapshot = new Uint8Array(SNAPSHOT_BYTES).fill(1).buffer;

    await follow(bob, alice);
    alice.socket.sendFrame(snapshot);
    alice.socket.send({ place: 'after', type: 'look' });

    const looked = { id: alice.id, place: 'after', type: 'looked' };

    expect(await bob.socket.read()).toStrictEqual(snapshot);
    expect(await bob.socket.read()).toStrictEqual(looked);
    expect(await carol.socket.read()).toStrictEqual(looked);
  });

  it('tells a person who follows them, and tells the follower whom they follow', async () => {
    const [alice, bob, carol] = await openTogether('branch:follow');

    bob.socket.send({ id: alice.id, type: 'follow' });

    expect(await bob.socket.read()).toStrictEqual({ id: alice.id, type: 'following' });

    expect(await alice.socket.read()).toStrictEqual({
      followerIds: [bob.id],
      type: 'followed',
    });

    bob.socket.send({ id: carol.id, type: 'follow' });

    expect(await bob.socket.read()).toStrictEqual({ id: carol.id, type: 'following' });
    expect(await alice.socket.read()).toStrictEqual({ followerIds: [], type: 'followed' });
    expect(await carol.socket.read()).toStrictEqual({ followerIds: [bob.id], type: 'followed' });
  });

  it('ends when the follower stops', async () => {
    const [alice, bob] = await openTogether('branch:unfollow');

    await follow(bob, alice);
    bob.socket.send({ id: null, type: 'follow' });

    expect(await bob.socket.read()).toStrictEqual({ id: null, type: 'following' });
    expect(await alice.socket.read()).toStrictEqual({ followerIds: [], type: 'followed' });

    alice.socket.sendFrame(new ArrayBuffer(1));
    alice.socket.send({ place: 'after', type: 'look' });

    expect(await bob.socket.read()).toMatchObject({ type: 'looked' });
  });

  it('ends when the follower leaves', async () => {
    const [alice, bob] = await openTogether('branch:follower-leaves');

    await follow(bob, alice);
    bob.socket.close();

    expect(await alice.socket.read()).toStrictEqual({ id: bob.id, type: 'left' });
    expect(await alice.socket.read()).toStrictEqual({ followerIds: [], type: 'followed' });
  });

  it.each([
    ['who left', (): string => 'gone'],
    ['who is the follower', ({ id }: Visit): string => id],
  ])('refuses a person %s', async (_title, pickId) => {
    const alice = await openBoard(ALICE, 'branch:follow-nobody');

    alice.socket.send({ id: pickId(alice), type: 'follow' });

    expect(await alice.socket.read()).toStrictEqual({ id: null, type: 'following' });
  });
});

describe('invite', () => {
  it('asks everyone else on the board, and not the person who invites', async () => {
    const [alice, bob, carol] = await openTogether('branch:invite');

    alice.socket.send({ type: 'invite' });
    bob.socket.send({ cursor: null, type: 'cursor' });

    const invited = { id: alice.id, type: 'invited' };

    expect(await bob.socket.read()).toStrictEqual(invited);
    expect(await carol.socket.read()).toStrictEqual(invited);
    expect(await alice.socket.read()).toStrictEqual({ cursor: null, id: bob.id, type: 'cursor' });
  });

  it('asks once in ten seconds for each person, also from a page that opens again', async () => {
    const board = 'branch:invite-often';

    goBack(FIVE_MINUTES_MS);

    const bob = await openBoard(BOB, board);
    const firstPage = await openBoard(ALICE, board);

    await bob.socket.read();
    firstPage.socket.send({ type: 'invite' });

    expect(await bob.socket.read()).toStrictEqual({ id: firstPage.id, type: 'invited' });

    // Bob hears nothing of a repeat, and the page stays open.
    firstPage.socket.send({ type: 'invite' });
    firstPage.socket.send({ cursor: null, type: 'cursor' });

    expect(await bob.socket.read()).toMatchObject({ id: firstPage.id, type: 'cursor' });

    firstPage.socket.close();

    expect(await bob.socket.read()).toMatchObject({ id: firstPage.id, type: 'left' });

    const secondPage = await openBoard(ALICE, board);

    await bob.socket.read();
    secondPage.socket.send({ type: 'invite' });
    secondPage.socket.send({ cursor: null, type: 'cursor' });

    expect(await bob.socket.read()).toMatchObject({ id: secondPage.id, type: 'cursor' });

    vi.setSystemTime(Date.now() + TEN_SECONDS_MS);
    secondPage.socket.send({ type: 'invite' });

    expect(await bob.socket.read()).toStrictEqual({ id: secondPage.id, type: 'invited' });
  });
});

it.each([
  ['a text that is no JSON', 'hello'],
  ['a message of an unknown type', '{"type":"dance"}'],
])('passes over %s, and the page stays on the board', async (_title, frame) => {
  const [alice, bob] = await openTogether(`branch:unknown-${String(frame.length)}`);

  alice.socket.sendFrame(frame);
  alice.socket.send({ cursor: null, type: 'cursor' });

  expect(await bob.socket.read()).toStrictEqual({ cursor: null, id: alice.id, type: 'cursor' });
});

it('tells the open pages about a new version, and not about the same one', async () => {
  const board = 'branch:new-version';

  await uploadVersion(CI, board, { 'web/iframe.html': 'one' });

  const alice = await openBoard(ALICE, board);

  await uploadVersion(CI, board, { 'web/iframe.html': 'one' });

  const second = await uploadVersion(CI, board, { 'web/iframe.html': 'two' });

  expect(await alice.socket.read()).toStrictEqual({ id: second, type: 'version' });
});

it('keeps the people and the follows while the board sleeps', async () => {
  const board = 'branch:hibernation';
  const [alice, bob] = await openTogether(board);

  await follow(bob, alice);
  await evictDurableObject(env.BOARDS.getByName(board));
  alice.socket.sendFrame(new ArrayBuffer(1));

  expect(await bob.socket.read()).toStrictEqual(new ArrayBuffer(1));
});

describe('closes the socket on', () => {
  it.each([
    ['a message over 8 KiB', ' '.repeat(MAX_MESSAGE_LENGTH + 1), MESSAGE_TOO_BIG],
    ['mirror events over 4 MiB', new ArrayBuffer(MAX_MIRROR_FRAME_BYTES + 1), MESSAGE_TOO_BIG],
  ])('%s', async (_title, frame, code) => {
    const { socket } = await openBoard(ALICE, 'branch:bad-frame');

    socket.sendFrame(frame);

    expect(await socket.waitForClose()).toBe(code);
  });
});

describe('opens no socket for', () => {
  it.each([
    {
      claims: CI,
      headers: { origin: BOARD_ORIGIN, upgrade: 'websocket' },
      status: FORBIDDEN,
      who: 'CI',
    },
    {
      claims: ALICE,
      headers: { origin: 'https://evil.example', upgrade: 'websocket' },
      status: FORBIDDEN,
      who: 'another site',
    },
    {
      claims: ALICE,
      headers: { origin: BOARD_ORIGIN },
      status: UPGRADE_REQUIRED,
      who: 'a plain request',
    },
  ])('$who', async ({ claims, headers, status }) => {
    const response = await requestSocket(claims, 'branch:main', headers);

    expect(response.status).toBe(status);
    expect(response.webSocket).toBeNull();
  });
});
