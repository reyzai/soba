import type { JWTPayload } from 'jose';

import { createHash } from 'node:crypto';
import { z } from 'zod';

import { toVersionPath } from '#server/version-path.ts';

import { PAGES_ORIGIN, send } from './worker-request.ts';

const SERVICE_UNAVAILABLE = 503;

// The path of each file and its text.
export type Files = Readonly<Record<string, string>>;

const CREATED_VERSION = z.strictObject({ id: z.string(), missing: z.array(z.string()) });

export function toHash(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}

export function toBoardPath(board: string): string {
  return `/api/boards/${encodeURIComponent(board)}`;
}

export function toFilePath(board: string, text: string): string {
  return `${toBoardPath(board)}/files/${toHash(text)}`;
}

export function toStoryUrl(board: string, versionId: string, file: string): string {
  return `${PAGES_ORIGIN}${toVersionPath(board, versionId)}/${file}`;
}

export async function requestVersion(
  claims: JWTPayload,
  board: string,
  files: Files,
): Promise<Response> {
  const hashes = Object.entries(files).map(([path, text]) => [path, toHash(text)] as const);

  return send(claims, `${toBoardPath(board)}/versions`, {
    body: JSON.stringify({ files: Object.fromEntries(hashes) }),
    method: 'POST',
  });
}

export async function createVersion(
  claims: JWTPayload,
  board: string,
  files: Files,
): Promise<z.infer<typeof CREATED_VERSION>> {
  const response = await requestVersion(claims, board, files);

  return CREATED_VERSION.parse(await response.json());
}

export async function uploadFile(
  claims: JWTPayload,
  board: string,
  text: string,
): Promise<Response> {
  return send(claims, toFilePath(board, text), { body: text, method: 'PUT' });
}

export async function publishVersion(
  claims: JWTPayload,
  board: string,
  versionId: string,
): Promise<Response> {
  return send(claims, `${toBoardPath(board)}/versions/${versionId}/publish`, { method: 'POST' });
}

// A test that goes on after a refused step waits for a message that never comes.
export async function requireOk(response: Response): Promise<void> {
  if (!response.ok) {
    throw new Error(`The server answered ${String(response.status)} ${await response.text()}`);
  }
}

// An alarm can run a clean-up during an upload. The upload client then sends the file again.
async function sendFile(claims: JWTPayload, board: string, text: string): Promise<Response> {
  const response = await uploadFile(claims, board, text);

  if (response.status === SERVICE_UNAVAILABLE) {
    return uploadFile(claims, board, text);
  }

  return response;
}

// What the upload client does: it sends the files that the server misses, then publishes.
export async function uploadVersion(
  claims: JWTPayload,
  board: string,
  files: Files,
): Promise<string> {
  const { id, missing } = await createVersion(claims, board, files);

  const missingTexts = Object.values(files).filter((text) => missing.includes(toHash(text)));

  await Promise.all(
    missingTexts.map(async (text) => requireOk(await sendFile(claims, board, text))),
  );

  await requireOk(await publishVersion(claims, board, id));

  return id;
}
