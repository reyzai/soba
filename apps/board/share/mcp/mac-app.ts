import { once } from 'node:events';
import { connect } from 'node:net';
import { homedir } from 'node:os';
import path from 'node:path';
import { env } from 'node:process';
import { text } from 'node:stream/consumers';
import { setTimeout as wait } from 'node:timers/promises';
import { z } from 'zod';

import { readOutput } from '#share/run-program.ts';
import { readJson } from '#src/read-json.ts';

// The ID of the Mac app, by which macOS finds it.
const APP_ID = 'ai.reyz.soba';

const LONGEST_START_MS = 15_000;
const CHECK_EVERY_MS = 250;

const ANSWER = z.discriminatedUnion('type', [
  z.object({ type: z.literal('opened') }),
  z.object({
    data: z.base64(),
    error: z.string().nullable(),
    pressError: z.string().nullable(),
    type: z.literal('picture'),
  }),
  z.object({ reason: z.string(), type: z.literal('failed') }),
]);

const FAILURE = z.enum([
  'badRequest',
  'closed',
  'notShown',
  'signedOut',
  'unknownServer',
  'unreachable',
]);

type AppAnswer = z.infer<typeof ANSWER>;

export type AppFailure = z.infer<typeof FAILURE>;

type AppRequest =
  (PageView & { readonly type: 'takePicture' }) | { readonly type: 'open'; readonly view: string };

export interface AppPicture {
  readonly error: string | null;
  // A PNG file.
  readonly picture: Buffer;
  readonly pressError: string | null;
}

export interface PageView {
  readonly height: number;
  readonly page: string;
  readonly theme: 'dark' | 'light';
  readonly width: number;
}

// What the app did not do, and why.
export class AppError extends Error {
  public override readonly name = 'AppError';
  public readonly reason: AppFailure;

  public constructor(reason: AppFailure) {
    super(`The Mac app of Soba answered: ${reason}`);

    this.reason = reason;
  }
}

function findSocket(): string {
  return (
    env['SOBA_APP_SOCKET'] ??
    path.join(homedir(), 'Library/Application Support', APP_ID, 'agents.sock')
  );
}

// Only a person who runs the app has the socket, so a failure to connect says that the app is closed.
async function send(request: AppRequest): Promise<AppAnswer> {
  const socket = connect(findSocket());

  try {
    await once(socket, 'connect');
  } catch {
    throw new AppError('closed');
  }

  socket.end(`${JSON.stringify(request)}\n`);

  const answer = readJson(ANSWER, await text(socket));

  if (answer === null) {
    throw new AppError('notShown');
  }

  // A later app can have a reason that this version does not know.
  if (answer.type === 'failed') {
    throw new AppError(FAILURE.safeParse(answer.reason).data ?? 'notShown');
  }

  return answer;
}

async function sendOnceStarted(request: AppRequest, end: number): Promise<AppAnswer> {
  try {
    return await send(request);
  } catch (error) {
    if (!(error instanceof AppError && error.reason === 'closed') || Date.now() > end) {
      throw error;
    }
  }

  await wait(CHECK_EVERY_MS);

  return sendOnceStarted(request, end);
}

// Shows a view of a board in the app, and starts the app first when it is closed.
export async function openInApp(view: string): Promise<void> {
  const request: AppRequest = { type: 'open', view };

  try {
    await send(request);
  } catch (error) {
    if (!(error instanceof AppError && error.reason === 'closed')) {
      throw error;
    }

    await readOutput('open', ['-b', APP_ID]);
    await sendOnceStarted(request, Date.now() + LONGEST_START_MS);
  }
}

// Draws a page in the app, with the sign-in of the person. It starts no app.
export async function takeAppPicture(view: PageView): Promise<AppPicture> {
  const answer = await send({ ...view, type: 'takePicture' });

  if (answer.type !== 'picture') {
    throw new AppError('notShown');
  }

  const { data, error, pressError } = answer;

  return { error, picture: Buffer.from(data, 'base64'), pressError };
}
