import type { JWTPayload } from 'jose';

import { evictDurableObject, reset, runDurableObjectAlarm } from 'cloudflare:test';
import { env } from 'cloudflare:workers';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Refusal, ReportedText, TextEdit } from '#server/text-edit.ts';

import type { Visit } from './board-socket.ts';
import type { Texts } from './text-edit-request.ts';

import { ALICE, ALICES_BOARD, BOB, CI } from './access-token.ts';
import { BoardSocket, openBoard, requestSocket } from './board-socket.ts';
import {
  INVITE,
  INVITE_PATH,
  lockText,
  readTextList,
  requestEdit,
  TEXTS,
  toEnglish,
  uploadTexts,
} from './text-edit-request.ts';
import { requireOk, toBoardPath } from './upload.ts';
import { send } from './worker-request.ts';

const FORBIDDEN = 403;
const UPGRADE_REQUIRED = 426;

const GONE = 4410;
const TOKEN_EXPIRED = 3000;

const NOW = '2026-05-04T09:30:00.000Z';
const AFTER_THE_SILENCE = '2026-05-04T09:34:00.000Z';
const AFTER_THE_TOKEN = '2026-05-04T11:00:00.000Z';

const TOOL_HEADERS = { upgrade: 'websocket' };

afterEach(async () => {
  vi.useRealTimers();
  // A deleted board cleans up once more at its alarm, and that would interrupt the uploads of the next test.
  await reset();
});

// Alice's board belongs to her, so she publishes it and CI does not.
async function publishInvite(invite: Texts['invite'] = TEXTS.invite): Promise<void> {
  await uploadTexts(ALICES_BOARD, { ...TEXTS, invite }, ALICE);
}

beforeEach(async () => publishInvite());

async function requestShare(
  claims: JWTPayload,
  board = ALICES_BOARD,
  headers: Readonly<Record<string, string>> = TOOL_HEADERS,
): Promise<Response> {
  return send(claims, `${toBoardPath(board)}/text-edits/socket`, { headers });
}

interface TextState {
  readonly edits: readonly TextEdit[];
  readonly isShareRunning: boolean;
}

// The next message of a page or of a share, which has to be about the new texts.
async function readTexts(socket: BoardSocket): Promise<TextState> {
  const message = await socket.read();

  if (message instanceof ArrayBuffer || message === 'pong' || message.type !== 'text-edits') {
    return readTexts(socket);
  }

  return message;
}

// What `soba share` does on the computer of Alice.
async function startShare(): Promise<BoardSocket> {
  const { status, webSocket } = await requestShare(ALICE);

  if (webSocket === null) {
    throw new Error(`The share got no socket: ${String(status)}`);
  }

  return new BoardSocket(webSocket);
}

// Bob saves a new text on a page of his own.
async function saveInvite(text: string): Promise<void> {
  const page = await openBoard(BOB, ALICES_BOARD);
  const lockId = await lockText(page, []);

  await requireOk(
    await requestEdit(BOB, ALICES_BOARD, {
      body: { ...INVITE, lockId, texts: [toEnglish(text)] },
    }),
  );
}

function report(share: BoardSocket, text: string, refusal: Refusal | null = null): void {
  const place = { ...INVITE, locale: 'en', path: INVITE_PATH };
  const texts: readonly ReportedText[] = [{ ...place, refusal, text }];

  share.sendFrame(JSON.stringify({ texts }));
}

interface Scene {
  readonly bob: Visit;
  readonly share: BoardSocket;
}

// The share of Alice runs, and Bob looks at her board.
async function openScene(): Promise<Scene> {
  const share = await startShare();

  await readTexts(share);

  return { bob: await openBoard(BOB, ALICES_BOARD), share };
}

// Bob saves a text, and the share writes it into the file.
async function writeInvite({ bob, share }: Scene, text: string): Promise<TextState> {
  await saveInvite(text);
  await readTexts(bob.socket);
  report(share, text);

  return readTexts(bob.socket);
}

async function readSavedTexts(): Promise<readonly TextEdit[]> {
  return readTextList(await requestEdit(BOB, ALICES_BOARD, { headers: {}, method: 'GET' }));
}

describe('the socket of a share', () => {
  it('opens for the tool of the owner of the live board, and for nobody else', async () => {
    const answers = await Promise.all([
      requestShare(BOB),
      requestShare(CI),
      requestShare(ALICE, 'branch:feat/menu'),
      requestShare(ALICE, ALICES_BOARD, { ...TOOL_HEADERS, origin: 'https://other.example' }),
      requestShare(ALICE, ALICES_BOARD, {}),
      requestSocket(ALICE, ALICES_BOARD, TOOL_HEADERS),
    ]);

    expect(answers.map(({ status }) => status)).toStrictEqual([
      FORBIDDEN,
      FORBIDDEN,
      FORBIDDEN,
      FORBIDDEN,
      UPGRADE_REQUIRED,
      FORBIDDEN,
    ]);
  });

  it('brings the texts from before its start, and each one after that', async () => {
    await saveInvite('Ask');

    const share = await startShare();

    expect(await readTexts(share)).toMatchObject({
      edits: [{ codeText: null, from: 'Invite', people: [{ id: BOB.sub }], to: 'Ask' }],
    });

    await saveInvite('Bring in');

    expect(await readTexts(share)).toMatchObject({ edits: [{ to: 'Bring in' }] });
  });

  it('is no participant, and each page hears when it opens and ends', async () => {
    const early = await openBoard(BOB, ALICES_BOARD);
    const share = await startShare();
    const opened = await readTexts(early.socket);
    const late = await openBoard(BOB, ALICES_BOARD);

    expect(early.isShareRunning).toBe(false);
    expect(opened.isShareRunning).toBe(true);
    expect(late.isShareRunning).toBe(true);
    expect(late.participants).toHaveLength(2);

    share.close();

    expect(await readTexts(late.socket)).toMatchObject({ isShareRunning: false });
  });

  it('goes on after the board slept', async () => {
    const { bob, share } = await openScene();

    await evictDurableObject(env.BOARDS.getByName(ALICES_BOARD));

    expect(await writeInvite({ bob, share }, 'Ask')).toMatchObject({
      edits: [{ codeText: 'Ask' }],
      isShareRunning: true,
    });
  });

  it('counts no more once the computer is silent', async () => {
    vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });

    const { bob } = await openScene();

    vi.setSystemTime(new Date(AFTER_THE_SILENCE));
    bob.socket.close();

    const other = await openBoard(BOB, ALICES_BOARD);

    await runDurableObjectAlarm(env.BOARDS.getByName(ALICES_BOARD));

    expect(await readTexts(other.socket)).toMatchObject({ isShareRunning: false });
  });

  it('ends with the token of its person, and gets no text after that', async () => {
    vi.useFakeTimers({ now: new Date(NOW), toFake: ['Date'] });

    const { share } = await openScene();

    vi.setSystemTime(new Date(AFTER_THE_TOKEN));
    await saveInvite('Ask');

    expect(await share.waitForClose()).toBe(TOKEN_EXPIRED);
  });

  it('ends with its board', async () => {
    const { share } = await openScene();

    await env.BOARDS.getByName(ALICES_BOARD).delete();

    expect(await share.waitForClose()).toBe(GONE);
  });
});

describe('a text that the share wrote into the code', () => {
  it('says so on every page, and leaves the list with the version that has it', async () => {
    const scene = await openScene();

    expect(await writeInvite(scene, 'Ask')).toMatchObject({
      edits: [{ codeRefusal: null, codeText: 'Ask', to: 'Ask' }],
    });

    // A build from before the write.
    await publishInvite('Invite');

    expect(await readSavedTexts()).toMatchObject([{ codeText: 'Ask' }]);

    await publishInvite('Ask');

    expect(await readSavedTexts()).toStrictEqual([]);
  });

  it('is still known when its author changes it again', async () => {
    const scene = await openScene();

    await writeInvite(scene, 'Ask');
    await saveInvite('Bring in');

    expect(await readSavedTexts()).toMatchObject([
      { codeText: 'Ask', from: 'Invite', to: 'Bring in' },
    ]);

    await publishInvite('Ask');

    expect(await readSavedTexts()).toMatchObject([
      { codeText: null, conflict: null, from: 'Ask', to: 'Bring in' },
    ]);
  });

  it('goes back to the original when its author writes that one again', async () => {
    const scene = await openScene();

    await writeInvite(scene, 'Ask');
    await saveInvite('Invite');

    expect(await readSavedTexts()).toMatchObject([{ codeText: 'Ask', to: 'Invite' }]);

    report(scene.share, 'Invite');
    await readTexts(scene.bob.socket);

    expect(await readTexts(scene.bob.socket)).toMatchObject({ edits: [] });
  });

  it('goes out of the code when somebody drops it', async () => {
    const scene = await openScene();
    const { edits } = await writeInvite(scene, 'Ask');

    await requestEdit(ALICE, ALICES_BOARD, { method: 'DELETE', path: `/${edits[0]?.id}` });

    const [undone] = await readSavedTexts();

    expect(undone).toMatchObject({
      codeText: 'Ask',
      from: 'Invite',
      people: [{ id: BOB.sub }, { id: ALICE.sub }],
      to: 'Invite',
    });

    // Another press leaves the text in the code.
    await requestEdit(BOB, ALICES_BOARD, { method: 'DELETE', path: `/${undone?.id}` });

    expect(await readSavedTexts()).toStrictEqual([]);
  });

  it('takes no word of the share about a text that changed since', async () => {
    const { bob, share } = await openScene();

    await saveInvite('Ask');
    await saveInvite('Bring in');
    report(share, 'Ask', 'conflict');
    report(share, 'Ask');
    await readTexts(bob.socket);
    await readTexts(bob.socket);
    await readTexts(bob.socket);

    expect(await readTexts(bob.socket)).toMatchObject({
      edits: [{ codeRefusal: null, codeText: 'Ask', to: 'Bring in' }],
    });
  });
});

describe('a text that the share left out', () => {
  it('says why, until its author saves it again', async () => {
    const { bob, share } = await openScene();

    await saveInvite('Ask');
    await readTexts(bob.socket);
    report(share, 'Ask', 'conflict');

    expect(await readTexts(bob.socket)).toMatchObject({ edits: [{ codeRefusal: 'conflict' }] });

    await saveInvite('Ask');

    expect(await readSavedTexts()).toMatchObject([
      { codeRefusal: null, codeText: null, to: 'Ask' },
    ]);
  });

  it('gets another try with each new version', async () => {
    const { bob, share } = await openScene();

    await saveInvite('Ask');
    await readTexts(bob.socket);
    report(share, 'Ask', 'conflict');
    await readTexts(bob.socket);
    await publishInvite();

    expect(await readSavedTexts()).toMatchObject([{ codeRefusal: null, to: 'Ask' }]);
  });
});
