import type { ServerResponse } from 'node:http';

import { createServer } from 'node:http';
import { afterAll, beforeAll, expect, it } from 'vitest';
import { z } from 'zod';

import { hasOpenRequest, watchRequests } from './open-requests.ts';

// The answer waits until the test ends it.
let arrival = Promise.withResolvers<ServerResponse>();

const server = createServer(({ method }, response) => {
  response.setHeader('access-control-allow-origin', '*');
  response.setHeader('access-control-allow-headers', '*');

  // The browser asks first whether it may read the answer.
  if (method === 'OPTIONS') {
    response.end();
  } else {
    arrival.resolve(response);
  }
});

async function loadWithXhr(url: string): Promise<void> {
  const { promise, resolve } = Promise.withResolvers<undefined>();
  const request = new XMLHttpRequest();

  request.addEventListener('loadend', () => {
    resolve(undefined);
  });

  request.open('GET', url);
  request.send();
  await promise;
}

beforeAll(async () => {
  const { promise, resolve } = Promise.withResolvers<undefined>();

  server.listen(0, () => {
    resolve(undefined);
  });

  await promise;
  watchRequests();
});

afterAll(() => {
  server.close();
});

function toUrl(): string {
  const { port } = z.object({ port: z.number() }).parse(server.address());

  return `http://localhost:${String(port)}/`;
}

it.each([
  [
    'fetch',
    async (url: string): Promise<void> => {
      await fetch(url);
    },
  ],
  ['XMLHttpRequest', loadWithXhr],
])('knows that a request of %s is open until its answer comes', async (_name, load) => {
  arrival = Promise.withResolvers<ServerResponse>();

  const loading = load(toUrl());
  const answer = await arrival.promise;

  expect(hasOpenRequest()).toBe(true);

  answer.end('[]');
  await loading;

  expect(hasOpenRequest()).toBe(false);
});

it('knows that a request ended also when no server answers', async () => {
  await expect(fetch('http://localhost:1/')).rejects.toThrow();

  expect(hasOpenRequest()).toBe(false);
});
