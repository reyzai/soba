import type { Hono } from 'hono';
import type { IncomingMessage, ServerResponse } from 'node:http';

import { pipeline } from 'node:stream';

import type { GuardEnv } from '#server/request-guards.ts';

import { toFetchRequest, toOrigin } from './node-request.ts';

const BAD_REQUEST = 400;

async function* writeAnswer<Env extends GuardEnv>(
  app: Hono<Env>,
  request: IncomingMessage,
  response: ServerResponse,
): AsyncGenerator<string> {
  try {
    const answer = await app.fetch(toFetchRequest(request), { BOARD_ORIGIN: toOrigin(request) });
    const body = await answer.text();

    response.writeHead(answer.status, Object.fromEntries(answer.headers));

    yield body;
  } catch {
    // A request that no browser sends, such as one with the method TRACE, ends here and not the program.
    response.writeHead(BAD_REQUEST);
  }
}

// Lets an app for the server of a team answer on this computer too.
export function answerWithApp<Env extends GuardEnv>(
  app: Hono<Env>,
  request: IncomingMessage,
  response: ServerResponse,
): void {
  // A page that closes before its answer is no problem.
  pipeline(writeAnswer(app, request, response), response, () => undefined);
}
