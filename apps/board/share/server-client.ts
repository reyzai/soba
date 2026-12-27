import type { z } from 'zod';

import pRetry, { AbortError } from 'p-retry';

import { UnavailableError } from './unavailable-error.ts';

const MULTIPLE_CHOICES = 300;
const BAD_REQUEST = 400;
const TOO_MANY_REQUESTS = 429;
const INTERNAL_SERVER_ERROR = 500;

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
    const message = `${method} ${url.pathname} answered ${status} ${reason}`.trimEnd();
    const canRetry = status >= INTERNAL_SERVER_ERROR || status === TOO_MANY_REQUESTS;

    throw canRetry ? new UnavailableError(message) : new AbortError(message);
  }

  async #fetchAnswer(url: URL, request: RequestInit): Promise<Response> {
    try {
      return await fetch(url, request);
    } catch (error) {
      throw new UnavailableError(`${this.#address} gives no answer.`, { cause: error });
    }
  }
}
