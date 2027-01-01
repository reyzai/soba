import pMap from 'p-map';

import type { BoardClient } from '#share/board-client.ts';

import { MissingError } from '#share/missing-error.ts';

// How often it looks if the board has to hear of it.
const STEP_MS = 3000;

// The board takes a longer silence for a computer that is gone.
const LONGEST_SILENCE_MS = 30_000;

type Send = (request: (server: BoardClient) => Promise<void>) => Promise<void>;

// Tells the board that a comparison runs, or that it failed. The builds of its commits can take minutes.
export class ComparisonReport implements AsyncDisposable {
  #hasFailed = false;
  #isNew = true;
  #isSupported = true;
  #lastSend: Promise<void> = Promise.resolve();
  readonly #send: Send;
  #sentAt = 0;
  readonly #timer: NodeJS.Timeout;
  readonly #versionIds: readonly string[];

  // The versions that wait for their looks.
  public constructor(versionIds: readonly string[], send: Send) {
    this.#send = send;
    this.#versionIds = versionIds;

    this.#timer = setInterval(() => {
      this.#lastSend = this.#sendNext(this.#lastSend);
    }, STEP_MS);

    this.#timer.unref();
    this.#lastSend = this.#sendStep();
  }

  // The board says so in place of the progress.
  public async fail(): Promise<void> {
    this.#hasFailed = true;
    this.#isNew = true;
    await this.#lastSend;
    await this.#sendStep();
  }

  // No step comes after it.
  public async [Symbol.asyncDispose](): Promise<void> {
    clearInterval(this.#timer);
    await this.#lastSend;
  }

  async #sendNext(previous: Promise<void>): Promise<void> {
    await previous;
    await this.#sendStep();
  }

  async #sendStep(): Promise<void> {
    const isSilent = Date.now() - this.#sentAt >= LONGEST_SILENCE_MS;

    if (!this.#isSupported || (!this.#isNew && !isSilent)) {
      return;
    }

    this.#isNew = false;
    this.#sentAt = Date.now();

    const comparison = {
      checkedCount: 0,
      hasFailed: this.#hasFailed,
      looks: {},
      stateCount: 0,
    };

    try {
      await this.#send(async (server) => {
        await pMap(this.#versionIds, async (id) => server.saveComparison(id, comparison), {
          concurrency: 1,
        });
      });
    } catch (error) {
      // A server from before takes only the whole answer. Any other failure waits for the next step.
      this.#isSupported = !(error instanceof MissingError);
      this.#isNew = true;
    }
  }
}
