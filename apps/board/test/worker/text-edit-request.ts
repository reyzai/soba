import type { MessageAddress, Placeholder } from '@soba/bridge/message-texts';
import type { JWTPayload } from 'jose';

import { env } from 'cloudflare:workers';
import { z } from 'zod';

import type { NewText, TextEdit, TextLock } from '#server/text-edit.ts';

import { TEXT_EDIT } from '#server/text-edit.ts';

import type { Visit } from './board-socket.ts';

import { ALICE, BOB, CI } from './access-token.ts';
import { openBoard } from './board-socket.ts';
import { requireOk, toBoardPath, uploadVersion } from './upload.ts';
import { BOARD_ORIGIN, send } from './worker-request.ts';

// What a browser says about a request of the board's own page.
const PAGE_HEADERS = { origin: BOARD_ORIGIN, 'sec-fetch-site': 'same-origin' };

const PLACEHOLDER = /\{\w+\}/gu;

const FAILURE = z.strictObject({ error: z.string() });
const TEXT_LIST = z.strictObject({ edits: z.array(TEXT_EDIT) });

// The only board that publishes texts.
export const MAIN_BOARD = env.BASELINE_BOARD;

export const INVITE = { catalog: 'apps/web', key: 'invite' };
export const INVITE_PATH = ['invite'];
export const COUNT = { catalog: 'apps/web', key: 'count' };
export const COUNT_PATH = ['count', 0, 'match', 'countPlural=one'];

export interface Texts {
  readonly count: string;
  // Nothing for a version that has no such text any more.
  readonly invite: string | null;
}

export const TEXTS = { count: '{count} invite', invite: 'Invite' } as const satisfies Texts;

function listPlaceholders(text: string): Placeholder[] {
  return [...text.matchAll(PLACEHOLDER)].map(([name]) => ({ isTag: false, text: name }));
}

// The `texts.json` of a Storybook with two messages.
function toTextsFile({ count, invite }: Texts): string {
  return JSON.stringify({
    'apps/web': {
      files: { en: 'apps/web/messages/en.json', tr: 'apps/web/messages/tr.json' },
      messages: {
        count: {
          places: 1,
          texts: {
            en: [
              {
                form: 'one',
                path: COUNT_PATH,
                placeholders: listPlaceholders(count),
                text: count,
              },
            ],
          },
        },
        invite: {
          places: 1,
          texts: {
            en:
              invite === null
                ? []
                : [{ form: null, path: INVITE_PATH, placeholders: [], text: invite }],
            tr: [{ form: null, path: INVITE_PATH, placeholders: [], text: 'Davet et' }],
          },
        },
      },
      reserved: ['{', '}'],
    },
  });
}

// CI publishes to the board of a branch, and a person to their live board.
export async function uploadTexts(
  board: string,
  texts: Texts = TEXTS,
  claims: JWTPayload = CI,
): Promise<string> {
  return uploadVersion(claims, board, {
    'web/iframe.html': board,
    'web/texts.json': toTextsFile(texts),
  });
}

interface EditRequest {
  readonly body?: object;
  readonly headers?: Readonly<Record<string, string>>;
  readonly method?: string;
  // The part of the address after the edits of the board.
  readonly path?: string;
}

export async function requestEdit(
  claims: JWTPayload,
  board: string,
  { body, headers = PAGE_HEADERS, method = 'POST', path = '' }: EditRequest,
): Promise<Response> {
  return send(claims, `${toBoardPath(board)}/text-edits${path}`, {
    body: body === undefined ? null : JSON.stringify(body),
    headers,
    method,
  });
}

export async function readTextList(response: Response): Promise<readonly TextEdit[]> {
  return TEXT_LIST.parse(await response.json()).edits;
}

export async function readError(response: Response): Promise<string> {
  return FAILURE.parse(await response.json()).error;
}

type OpenPage = Pick<Visit, 'socket'>;

// Reads the next message of the page, which has to be the list of locks.
export async function readLocks({ socket }: OpenPage): Promise<readonly TextLock[]> {
  const message = await socket.read();

  if (message instanceof ArrayBuffer || message === 'pong' || message.type !== 'text-locks') {
    throw new Error(`The page got no locks: ${JSON.stringify(message)}`);
  }

  return message.locks;
}

// Reads the next message of the page, which has to be the list of edits.
export async function readEdits({ socket }: OpenPage): Promise<readonly TextEdit[]> {
  const message = await socket.read();

  if (message instanceof ArrayBuffer || message === 'pong' || message.type !== 'text-edits') {
    throw new Error(`The page got no edits: ${JSON.stringify(message)}`);
  }

  return message.edits;
}

interface Lock {
  readonly isTakeover?: boolean;
  readonly message?: MessageAddress;
}

// The person takes the message, and each page hears it.
export async function lockText(
  visit: Visit,
  others: readonly Visit[],
  { isTakeover = false, message = INVITE }: Lock = {},
): Promise<string> {
  visit.socket.send({ isTakeover, message, type: 'lock-text' });

  const locks = await readLocks(visit);

  await Promise.all(others.map(async (other) => readLocks(other)));

  return locks.find(({ participantId }) => participantId === visit.id)?.id ?? '';
}

export function toEnglish(text: string): NewText {
  return { locale: 'en', path: INVITE_PATH, text };
}

// Alice saves a new English text alone on her board.
export async function saveMessage(
  board: string,
  message: MessageAddress,
  text: NewText,
): Promise<readonly TextEdit[]> {
  const alice = await openBoard(ALICE, board);
  const lockId = await lockText(alice, [], { message });

  await requireOk(await requestEdit(ALICE, board, { body: { ...message, lockId, texts: [text] } }));

  return readEdits(alice);
}

export async function saveInvite(board: string, text = 'Ask'): Promise<readonly TextEdit[]> {
  return saveMessage(board, INVITE, toEnglish(text));
}

export async function publishEdits(edits: readonly TextEdit[]): Promise<Response> {
  return requestEdit(ALICE, MAIN_BOARD, {
    body: { ids: edits.map(({ id }) => id) },
    path: '/publish',
  });
}

// What a page gets that opens now.
export async function readWelcomeEdits(board: string): Promise<readonly TextEdit[]> {
  const { textEdits } = await openBoard(BOB, board);

  return textEdits;
}
