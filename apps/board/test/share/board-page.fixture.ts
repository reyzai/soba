import { z } from 'zod';

import type { TextEdit } from '#server/text-edit.ts';

import { SERVER_MESSAGE } from '#server/board-messages.ts';
import { TEXT_EDIT } from '#server/text-edit.ts';

import type { AccessEdge } from './access-edge.fixture.ts';

const EVENT = z.object({ data: z.string() });
const TEXT_LIST = z.object({ edits: z.array(TEXT_EDIT) });

export interface NewText {
  readonly key: string;
  // The new text in each language that changes.
  readonly texts: Readonly<Record<string, string>>;
  // The author, when it is not the person who publishes.
  readonly token?: string;
}

function toBoardPath(board: string): string {
  return `/api/boards/${encodeURIComponent(board)}`;
}

// Saves a message as an open page of the board does. Each message has a page of its own, with the lock.
export async function saveText(
  edge: AccessEdge,
  board: string,
  { key, texts, token = edge.personToken }: NewText,
): Promise<number[]> {
  const message = { catalog: 'apps/web', key };
  const signIn = { 'cf-access-jwt-assertion': token };
  const headers = { ...signIn, upgrade: 'websocket' };
  const { webSocket } = await edge.sendFromPage(`${toBoardPath(board)}/socket`, { headers });

  if (!webSocket) {
    throw new Error('The board opened no socket.');
  }

  const { promise, resolve } = Promise.withResolvers<string>();

  webSocket.addEventListener('message', (event) => {
    const frame = SERVER_MESSAGE.parse(JSON.parse(EVENT.parse(event).data));
    const locks = frame.type === 'text-locks' ? frame.locks : [];
    const lock = locks.find((other) => other.message.key === key);

    if (lock !== undefined) {
      resolve(lock.id);
    }
  });

  webSocket.accept();
  webSocket.send(JSON.stringify({ isTakeover: true, message, type: 'lock-text' }));

  const response = await edge.sendFromPage(`${toBoardPath(board)}/text-edits`, {
    body: {
      ...message,
      lockId: await promise,
      texts: Object.entries(texts).map(([locale, text]) => ({ locale, path: [key], text })),
    },
    headers: signIn,
    method: 'POST',
  });

  webSocket.close();

  if (!response.ok) {
    throw new Error(`The board saved no text: ${response.status}.`);
  }

  return TEXT_LIST.parse(await response.json()).edits.map(({ id }) => id);
}

export async function publishTexts(
  edge: AccessEdge,
  board: string,
  texts: readonly NewText[],
): Promise<void> {
  const ids = await Promise.all(texts.map(async (text) => saveText(edge, board, text)));

  const response = await edge.sendFromPage(`${toBoardPath(board)}/text-edits/publish`, {
    // Each answer names every new text of the board.
    body: { ids: [...new Set(ids.flat())] },
    method: 'POST',
  });

  if (!response.ok) {
    throw new Error(`The board published no text: ${response.status}.`);
  }
}

export async function dropText(edge: AccessEdge, board: string, id: number): Promise<void> {
  await edge.sendFromPage(`${toBoardPath(board)}/text-edits/${id}`, { method: 'DELETE' });
}

// What the board knows about its new texts.
export async function readTexts(edge: AccessEdge, board: string): Promise<readonly TextEdit[]> {
  const response = await fetch(`${edge.address}${toBoardPath(board)}/text-edits`, {
    headers: { 'cf-access-token': edge.personToken },
  });

  return TEXT_LIST.parse(await response.json()).edits;
}
