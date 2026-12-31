import { SOBA_COMMAND } from '@soba/config';
import pRetry, { AbortError } from 'p-retry';
import { z } from 'zod';

import { MissingError } from './missing-error.ts';
import { UnavailableError } from './unavailable-error.ts';

const MULTIPLE_CHOICES = 300;
const BAD_REQUEST = 400;
const NOT_FOUND = 404;
const TOO_MANY_REQUESTS = 429;
const INTERNAL_SERVER_ERROR = 500;

const FAILURE = z.object({ error: z.string() });

// What a person can do about a refusal that has nothing to do with the request itself.
const REFUSAL_TEXTS: ReadonlyMap<string, string> = new Map([
  [
    'OTHER_REPOSITORY',
    `Another repository publishes this project. Set another "project" in soba.config.json. When it is the same repository at a new address, link it: ${SOBA_COMMAND} link`,
  ],
  [
    'NO_DEFAULT_PROJECT',
    'The settings of the server name no project. Set `project` in the soba.config.json that it is deployed with, and deploy it again.',
  ],
  [
    'PROJECT_REQUIRED',
    'The server has several projects. Set `project` in soba.config.json, so that it knows which one you mean.',
  ],
  ['WRONG_PROJECT', 'The board belongs to another project than `project` in soba.config.json.'],
]);

const RETRIES = 3;
const FIRST_RETRY_MS = 300;

export interface ServerClientOptions {
  readonly address: string;
  readonly headers: Headers;
}

// The requests to a server behind Access. Each one can run twice with the same result, so each has retries.
export class ServerClient {
  readonly #address: string;
  readonly #calls = new AbortController();
  readonly #headers: Headers;

  public constructor({ address, headers }: ServerClientOptions) {
    this.#address = address;
    this.#headers = headers;
  }

  public async readJson<Schema extends z.ZodType>(
    path: string,
    schema: Schema,
  ): Promise<z.infer<Schema>> {
    const response = await this.send('GET', path);

    return schema.parse(await response.json());
  }

  // Answers nothing for a file that is not there.
  public async findJson<Schema extends z.ZodType>(
    path: string,
    schema: Schema,
  ): Promise<z.infer<Schema> | null> {
    try {
      return await this.readJson(path, schema);
    } catch (error) {
      if (error instanceof MissingError) {
        return null;
      }

      throw error;
    }
  }

  public async send(method: string, path: string, body?: Blob): Promise<Response> {
    return pRetry(async () => this.#sendOnce(method, path, body), {
      minTimeout: FIRST_RETRY_MS,
      retries: RETRIES,
      signal: this.#calls.signal,
    });
  }

  public close(): void {
    this.#calls.abort();
  }

  async #sendOnce(method: string, path: string, body?: Blob): Promise<Response> {
    const url = new URL(path, this.#address);

    // Access answers a request without a sign-in with a redirect to its login page.
    const response = await this.#fetchAnswer(url, {
      body: body ?? null,
      headers: this.#headers,
      method,
      redirect: 'manual',
      signal: this.#calls.signal,
    });

    if (response.ok) {
      return response;
    }

    const { status } = response;

    if (status >= MULTIPLE_CHOICES && status < BAD_REQUEST) {
      throw new AbortError(
        `Cloudflare Access refused the sign-in. A person runs: cloudflared access login ${this.#address}`,
      );
    }

    const isJson = response.headers.get('content-type')?.startsWith('application/json') ?? false;
    const reason = isJson ? await response.text() : '';
    const refusal = this.#findRefusalText(reason);

    if (refusal !== undefined) {
      throw new AbortError(refusal);
    }

    const message = `${method} ${url.pathname} answered ${status} ${reason}`.trimEnd();

    if (status === NOT_FOUND) {
      throw new AbortError(new MissingError(message));
    }

    const canRetry = status >= INTERNAL_SERVER_ERROR || status === TOO_MANY_REQUESTS;

    throw canRetry ? new UnavailableError(message) : new AbortError(message);
  }

  #findRefusalText(answer: string): string | undefined {
    try {
      return REFUSAL_TEXTS.get(FAILURE.parse(JSON.parse(answer)).error);
    } catch {
      return undefined;
    }
  }

  async #fetchAnswer(url: URL, request: RequestInit): Promise<Response> {
    try {
      return await fetch(url, request);
    } catch (error) {
      throw new UnavailableError(`${this.#address} gives no answer.`, { cause: error });
    }
  }
}
