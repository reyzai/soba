import type { JWTPayload } from 'jose';

import { z } from 'zod';

import type { Thread } from '#server/thread.ts';

import { THREAD } from '#server/thread.ts';

import { ALICE, CI } from './access-token.ts';
import { toBoardPath, uploadVersion } from './upload.ts';
import { BOARD_ORIGIN, send } from './worker-request.ts';

// What a browser says about a request of the board's own page.
const PAGE_HEADERS = { origin: BOARD_ORIGIN, 'sec-fetch-site': 'same-origin' };

const ANSWER = z.strictObject({ thread: THREAD });

export const DRAFT = {
  anchor: 'button "Invite"',
  place: 'web/people',
  point: { x: 120.5, y: 48 },
  text: 'Is this button too low?',
};

interface ThreadRequest {
  readonly body?: object;
  readonly method: string;
  // The part of the address after the board.
  readonly path: string;
}

export function toThreadsPath(board: string): string {
  return `${toBoardPath(board)}/threads`;
}

// A request of a tool: it holds the token of a person or of CI, and no header of a browser.
export async function sendFromTool(
  claims: JWTPayload,
  board: string,
  { body, method, path }: ThreadRequest,
): Promise<Response> {
  return send(claims, `${toThreadsPath(board)}${path}`, {
    body: body === undefined ? null : JSON.stringify(body),
    method,
  });
}

export async function sendFromBrowser(
  claims: JWTPayload,
  board: string,
  { body, method, path }: ThreadRequest,
): Promise<Response> {
  return send(claims, `${toThreadsPath(board)}${path}`, {
    body: body === undefined ? null : JSON.stringify(body),
    headers: PAGE_HEADERS,
    method,
  });
}

export async function readThread(response: Response): Promise<Thread> {
  return ANSWER.parse(await response.json()).thread;
}

export async function createThread(board: string, text: string = DRAFT.text): Promise<Thread> {
  const response = await sendFromBrowser(ALICE, board, {
    body: { ...DRAFT, text },
    method: 'POST',
    path: '',
  });

  return readThread(response);
}

export async function addReply(claims: JWTPayload, board: string, thread: Thread): Promise<Thread> {
  const response = await sendFromBrowser(claims, board, {
    body: { text: 'It is.' },
    method: 'POST',
    path: `/${String(thread.id)}/comments`,
  });

  return readThread(response);
}

// A board that shows a version, with one thread of Alice.
export async function openThread(board: string): Promise<Thread> {
  await uploadVersion(CI, board, { 'web/iframe.html': board });

  return createThread(board);
}
