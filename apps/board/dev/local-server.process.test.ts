import { once } from 'node:events';
import { mkdtemp, rm } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Agent, fetch, WebSocket } from 'undici';
import { afterAll, beforeAll, expect, test } from 'vitest';

import type { ServerMessage } from '#server/board-messages.ts';

import { SERVER_MESSAGE } from '#server/board-messages.ts';
import { listenOnFreePort } from '#share/listen-on-free-port.ts';

import type { LocalServer } from './local-server.ts';

import { startLocalServer } from './local-server.ts';

const UNAUTHORIZED = 401;
const FORBIDDEN = 403;

const START_TIMEOUT_MS = 60_000;

// Not every system finds a name under `localhost`. A browser does.
const loopback = new Agent({
  connect: {
    lookup: (_hostname, _options, answer): void => {
      answer(null, [{ address: '127.0.0.1', family: 4 }]);
    },
  },
});

async function findFreePort(): Promise<number> {
  const server = createServer();
  const freePort = await listenOnFreePort(server);

  server.close();
  await once(server, 'close');

  return freePort;
}

let localServer: LocalServer;
let port: number;
let store: string;

beforeAll(async () => {
  port = await findFreePort();
  store = await mkdtemp(path.join(tmpdir(), 'soba-'));
  localServer = await startLocalServer({ client: './test/client', port, store });
}, START_TIMEOUT_MS);

afterAll(async () => {
  await localServer.close();
  await rm(store, { recursive: true });
});

function openBoard(hostname: string): WebSocket {
  const host = `${hostname}:${port}`;

  return new WebSocket(`ws://${host}/api/boards/live:alice:0123456789abcdef/socket`, {
    dispatcher: loopback,
    headers: { origin: `http://${host}` },
  });
}

async function readMessage(socket: WebSocket): Promise<ServerMessage> {
  const { promise, reject, resolve } = Promise.withResolvers<ServerMessage>();

  socket.addEventListener(
    'message',
    ({ data }) => {
      const message: unknown = JSON.parse(String(data));

      resolve(SERVER_MESSAGE.parse(message));
    },
    { once: true },
  );

  socket.addEventListener('error', reject, { once: true });

  return promise;
}

test('two hostnames are two people on one board', async () => {
  const alice = openBoard('alice.localhost');

  await expect(readMessage(alice)).resolves.toMatchObject({
    participants: [{ name: 'Alice Adams' }],
    type: 'welcome',
  });

  const joined = readMessage(alice);
  const bob = openBoard('bob.localhost');

  await expect(joined).resolves.toMatchObject({
    participant: { name: 'Bob Brown', personId: 'bob' },
    type: 'joined',
  });

  alice.close();
  bob.close();
});

test('serves the client to a person, and to nobody without one', async () => {
  const [signedIn, signedOut] = await Promise.all([
    fetch(`http://alice.localhost:${port}/`, { dispatcher: loopback }),
    fetch(`http://localhost:${port}/`, { dispatcher: loopback }),
  ]);

  expect(signedIn.ok).toBe(true);
  expect(signedOut.status).toBe(UNAUTHORIZED);
});

test("lets the board of a person alone frame and read that person's pages", async () => {
  const origin = `http://alice.localhost:${port}`;

  const response = await fetch(`http://pages.alice.localhost:${port}/missing.html`, {
    dispatcher: loopback,
    headers: { origin },
  });

  expect(response.headers.get('content-security-policy')).toBe(`frame-ancestors ${origin}`);
  expect(response.headers.get('access-control-allow-origin')).toBe(origin);
});

test('refuses a request that a page of a story sends to the board', async () => {
  const response = await fetch(`http://alice.localhost:${port}/api/boards`, {
    dispatcher: loopback,
    headers: { origin: `http://pages.alice.localhost:${port}`, 'sec-fetch-site': 'same-site' },
  });

  expect(response.status).toBe(FORBIDDEN);
});
