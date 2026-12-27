import type { JWTPayload } from 'jose';

import { toPagesOrigin } from '@soba/bridge/origins';
import { exports } from 'cloudflare:workers';

import { signAccessToken } from './access-token.ts';

export const BOARD_ORIGIN = 'https://design.example.com';
export const PAGES_ORIGIN = toPagesOrigin(BOARD_ORIGIN);

export async function send(
  claims: JWTPayload,
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  const headers = new Headers(init.headers);

  if (!headers.has('content-type')) {
    headers.set('content-type', 'application/json');
  }

  headers.set('cf-access-jwt-assertion', await signAccessToken(claims));

  return exports.default.fetch(new URL(path, BOARD_ORIGIN), { ...init, headers });
}
