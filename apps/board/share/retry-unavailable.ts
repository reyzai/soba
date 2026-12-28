import pRetry from 'p-retry';

import { printFailure } from './run-command.ts';
import { UnavailableError } from './unavailable-error.ts';

// The waits double, so the last try comes after 31 times the first wait.
const RETRIES = 5;

// Runs a task again while a server gives no answer. The task must take a second run of a part that it did.
export async function retryUnavailable<Result>(
  task: () => Promise<Result>,
  firstRetryMs: number,
): Promise<Result> {
  return pRetry(task, {
    minTimeout: firstRetryMs,
    onFailedAttempt: ({ error, retriesLeft }) => {
      if (retriesLeft > 0 && error instanceof UnavailableError) {
        printFailure(error);
        process.stderr.write('Trying again.\n');
      }
    },
    retries: RETRIES,
    shouldRetry: ({ error }) => error instanceof UnavailableError,
  });
}
