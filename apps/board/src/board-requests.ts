import { z } from 'zod';

import { isDesktopApp } from './is-desktop-app.ts';
import { needsSignIn } from './needs-sign-in.ts';
import { room } from './room.ts';

const NO_CONTENT = 204;
const LONGEST_WAIT_MS = 20_000;

// The key of the text for a request that got no answer.
export const NO_ANSWER = 'NO_ANSWER';

const FAILURE = z.object({ error: z.string() });

export interface RequestFailure {
  // The text for the person.
  readonly error: string;
}

export interface BoardRequest {
  readonly body?: object;
  readonly method: 'DELETE' | 'PATCH' | 'POST';
  readonly path: string;
}

interface SentRequest<Schema> extends BoardRequest {
  readonly answer: Schema;
  // What a person reads for an error code of the server, or for `NO_ANSWER`.
  readonly errorTexts: ReadonlyMap<string, string>;
}

async function readFailure(
  response: Response,
  errorTexts: ReadonlyMap<string, string>,
): Promise<RequestFailure> {
  if (needsSignIn(response)) {
    room.endSession();

    return {
      error: isDesktopApp()
        ? 'You are signed out. Sign in, then send it again.'
        : 'You are signed out. Copy any unsent text, then reload the page.',
    };
  }

  const { data } = FAILURE.safeParse(await response.json().catch(() => undefined));

  return { error: errorTexts.get(data?.error ?? '') ?? 'The server has a problem. Try again.' };
}

// Sends a change to the server. A deletion has no answer.
export async function sendBoardRequest<Schema extends z.ZodType>(
  request: SentRequest<Schema>,
): Promise<RequestFailure | { readonly answer: z.infer<Schema> | null }> {
  const { answer, body, errorTexts, method, path } = request;

  try {
    const response = await fetch(path, {
      ...(body !== undefined && { body: JSON.stringify(body) }),
      headers: { 'content-type': 'application/json' },
      method,
      redirect: 'manual',
      signal: AbortSignal.timeout(LONGEST_WAIT_MS),
    });

    if (!response.ok) {
      return await readFailure(response, errorTexts);
    }

    return {
      answer: response.status === NO_CONTENT ? null : answer.parse(await response.json()),
    };
  } catch {
    return {
      error:
        errorTexts.get(NO_ANSWER) ??
        'No answer from the server. Check your connection, then try again.',
    };
  }
}
