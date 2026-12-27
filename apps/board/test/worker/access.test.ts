import { exports } from 'cloudflare:workers';
import { describe, expect, it } from 'vitest';

import { ALICE, signAccessToken, signForeignToken } from './access-token.ts';

const OK = 200;
const UNAUTHORIZED = 401;
const BOARD_PAGE = 'https://design.example.com/';

type TokenFactory = () => Promise<string> | string;

const REFUSED_TOKENS: readonly (readonly [string, TokenFactory])[] = [
  ['that another key signed', async () => signForeignToken(ALICE)],
  ['of another application', async () => signAccessToken(ALICE, { audience: 'staging' })],
  [
    'of another team',
    async () => signAccessToken(ALICE, { issuer: 'https://other.cloudflareaccess.com' }),
  ],
  ['that expired', async () => signAccessToken(ALICE, { expiresAt: '-1h' })],
  ['that names nobody', async () => signAccessToken({})],
  ['of a person without an ID', async () => signAccessToken({ email: ALICE.email })],
  ['that is no token', () => 'no-token'],
];

async function openBoardPage(token?: string): Promise<Response> {
  return exports.default.fetch(BOARD_PAGE, {
    headers: token === undefined ? {} : { 'cf-access-jwt-assertion': token },
  });
}

it('serves the client of the board to a person whom Access signed in', async () => {
  const response = await openBoardPage(await signAccessToken(ALICE));

  expect(response.status).toBe(OK);
  expect(await response.text()).toContain('<title>Board</title>');
});

describe('refuses a request', () => {
  it('with no token', async () => {
    const response = await openBoardPage();

    expect(response.status).toBe(UNAUTHORIZED);
    expect(await response.json()).toStrictEqual({ error: 'UNAUTHENTICATED' });
  });

  it.each(REFUSED_TOKENS)('with a token %s', async (_token, createToken) => {
    const response = await openBoardPage(await createToken());

    expect(response.status).toBe(UNAUTHORIZED);
    expect(await response.json()).toStrictEqual({ error: 'UNAUTHENTICATED' });
  });
});

it('lets no page show the board in a frame', async () => {
  const response = await openBoardPage(await signAccessToken(ALICE));

  expect(response.headers.get('content-security-policy')).toBe("frame-ancestors 'none'");
  expect(response.headers.get('origin-agent-cluster')).toBe('?1');
  expect(response.headers.get('x-content-type-options')).toBe('nosniff');

  expect(response.headers.get('strict-transport-security')).toBe(
    'max-age=31536000; includeSubDomains',
  );
});
