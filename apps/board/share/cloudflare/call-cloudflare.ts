import { APIConnectionError, APIError } from 'cloudflare/core/error';
import { z } from 'zod';

import { UnavailableError } from '#share/unavailable-error.ts';

import type { Right } from './rights.ts';

import { MissingRightError } from './missing-right-error.ts';
import { NotEnabledError } from './not-enabled-error.ts';

const BAD_REQUEST = 400;
const UNAUTHORIZED = 401;
const FORBIDDEN = 403;
const NOT_FOUND = 404;
const TOO_MANY_REQUESTS = 429;
const SERVER_ERROR = 500;

const INVALID_HEADERS = 6003;
const INVALID_TOKEN = 1000;
const INVALID_ACCESS_TOKEN = 9109;
const R2_NOT_ENABLED = 10_042;

const ZERO_TRUST_NOT_ENABLED = 'not_enabled';

const REASON = z.object({ code: z.number().optional(), message: z.string().default('') });

const ANSWER = z.object({
  errors: z.array(REASON).default([]),
  status: z.number().default(0),
});

type Answer = z.infer<typeof ANSWER>;

const RUN_AGAIN = 'Run the same command again later. It goes on where it stopped.';

function toRefusal({ errors, status }: Answer, right: Right, options: ErrorOptions): Error {
  const codes = new Set(errors.map(({ code }) => code));

  if (codes.has(R2_NOT_ENABLED)) {
    return new NotEnabledError('R2 is not on in this Cloudflare account.', options);
  }

  if (errors.some(({ message }) => message.includes(ZERO_TRUST_NOT_ENABLED))) {
    return new NotEnabledError('Zero Trust is not on in this Cloudflare account.', options);
  }

  if (
    status === UNAUTHORIZED ||
    codes.has(INVALID_TOKEN) ||
    (status === BAD_REQUEST && codes.has(INVALID_HEADERS)) ||
    // Cloudflare has one code for a token that it does not know, and for one without a right.
    errors.some(({ code, message }) => code === INVALID_ACCESS_TOKEN && message.includes('token'))
  ) {
    return new Error(
      'Cloudflare does not know this API token. It is wrong, deleted or expired.',
      options,
    );
  }

  if (status === FORBIDDEN) {
    return new MissingRightError(
      `The API token misses a right: "${right}". Without the variable CLOUDFLARE_API_TOKEN, this command prints a link to a new token with every right that it needs.`,
      options,
    );
  }

  return new Error('Cloudflare refused a request.', options);
}

// Says in the words of a person why a call failed, with the words of Cloudflare as the cause. The message of the
// package holds the whole answer, so it stays out of what a person reads.
function toFailure(error: Error, right: Right): Error {
  if (error instanceof APIConnectionError) {
    return new UnavailableError(`Cloudflare gave no answer. ${RUN_AGAIN}`, { cause: error });
  }

  const answer = ANSWER.parse(error);
  const { errors, status } = answer;
  const words = errors.map(({ code, message }) => `${message}, code ${code}`).join('. ');
  const cause = new Error(words || `status ${status}`, { cause: error });

  if (status === TOO_MANY_REQUESTS) {
    return new UnavailableError(
      `Cloudflare takes no more requests of this account for a few minutes. ${RUN_AGAIN}`,
      { cause },
    );
  }

  return status >= SERVER_ERROR
    ? new UnavailableError(`Cloudflare has a problem. ${RUN_AGAIN}`, { cause })
    : toRefusal(answer, right, { cause });
}

// Runs a call that needs a right.
export async function callCloudflare<Result>(
  right: Right,
  call: () => Promise<Result>,
): Promise<Result> {
  try {
    return await call();
  } catch (error) {
    throw error instanceof APIError ? toFailure(error, right) : error;
  }
}

// Answers nothing when Cloudflare has no object with the name.
export async function findObject<Result>(
  right: Right,
  call: () => Promise<Result>,
): Promise<Result | undefined> {
  return callCloudflare(right, async () => {
    try {
      return await call();
    } catch (error) {
      if (error instanceof APIError && error.status === NOT_FOUND) {
        return undefined;
      }

      throw error;
    }
  });
}
