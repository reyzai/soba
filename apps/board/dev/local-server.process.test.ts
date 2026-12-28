import { CONFIG_FILE, parseConfig } from '@soba/config';
import { cp, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:net';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { Agent, fetch, WebSocket } from 'undici';
import { afterAll, beforeAll, expect, onTestFinished, test } from 'vitest';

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

// The client of the tests, with settings that give the server no name.
async function makeClient(): Promise<string> {
  const folder = await mkdtemp(path.join(tmpdir(), 'soba-client-'));
  const settingsFile = path.join(folder, CONFIG_FILE);

  await cp('./test/client', folder, { recursive: true });

  const { server, ...settings } = parseConfig(await readFile(settingsFile, 'utf-8'));

  await writeFile(
    settingsFile,
    JSON.stringify({ ...settings, server: { address: server?.address } }),
  );

  return folder;
}

let client: string;
let localServer: LocalServer;
let port: string;
let store: string;

beforeAll(async () => {
  store = await mkdtemp(path.join(tmpdir(), 'soba-'));
  client = await makeClient();
  localServer = await startLocalServer({ client, port: 0, store });
  ({ port } = new URL(localServer.address));
}, START_TIMEOUT_MS);

afterAll(async () => {
  await localServer.close();
  await Promise.all([client, store].map(async (folder) => rm(folder, { recursive: true })));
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

test('names the server by its host when the team gave it no name', async () => {
  const [projects, server] = await Promise.all(
    ['projects', 'server'].map(async (route) => {
      const response = await fetch(`http://alice.localhost:${port}/api/${route}`, {
        dispatcher: loopback,
      });

      return response.json();
    }),
  );

  expect(projects).toMatchObject({ serverName: `localhost:${port}` });
  expect(server).toMatchObject({ name: `localhost:${port}` });
});

test('names the port that another program has, and starts nothing', async () => {
  const other = createServer();
  const taken = await listenOnFreePort(other);

  onTestFinished(() => {
    other.close();
  });

  await expect(startLocalServer({ client, port: taken, store })).rejects.toThrow(
    `Soba cannot listen on 127.0.0.1:${taken}.`,
  );
});
