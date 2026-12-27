import pRetry, { AbortError } from 'p-retry';
import { z } from 'zod';

import type { PullRequestReport, ReportedText, TextEdit } from '#server/text-edit.ts';
import type { CreatedVersion } from '#server/version.ts';

import { MAX_TEXT_BODY_BYTES, TEXT_EDIT } from '#server/text-edit.ts';
import { CREATED_VERSION } from '#server/version.ts';

import { UnavailableError } from './unavailable-error.ts';

const MULTIPLE_CHOICES = 300;
const BAD_REQUEST = 400;
const TOO_MANY_REQUESTS = 429;
const INTERNAL_SERVER_ERROR = 500;

const TEXT_LIST = z.object({ edits: z.array(TEXT_EDIT) });

// The other half of a body has room for the address of the pull request and for the signs between the texts.
const MAX_REPORT_BYTES = MAX_TEXT_BODY_BYTES / 2;

const RETRIES = 3;
const FIRST_RETRY_MS = 300;

interface BoardClientOptions {
  readonly address: string;
  readonly board: string;
  // The git commit of the stories, where the caller knows it.
  readonly commit?: string | undefined;
  readonly headers: Headers;
  // What people call the board. The board of a branch needs none.
  readonly title?: string;
}

// The API of one board. Each call can run twice with the same result, so each call has retries.
export class BoardClient {
  readonly #address: string;
  readonly #calls = new AbortController();
  readonly #commit: string | undefined;
  readonly #headers: Headers;
  readonly #path: string;
  readonly #title: string | undefined;

  public constructor({ address, board, commit, headers, title }: BoardClientOptions) {
    this.#address = address;
    this.#commit = commit;
    this.#headers = headers;
    this.#path = `/api/boards/${encodeURIComponent(board)}`;
    this.#title = title;
  }

  public async createVersion(files: Readonly<Record<string, string>>): Promise<CreatedVersion> {
    const response = await this.#send('POST', '/versions', this.#toBody(JSON.stringify({ files })));

    return CREATED_VERSION.parse(await response.json());
  }

  public async uploadFile(hash: string, content: Blob): Promise<void> {
    await this.#send('PUT', `/files/${hash}`, content);
  }

  public async publishVersion(id: string): Promise<void> {
    const body = this.#toBody(JSON.stringify({ commit: this.#commit, title: this.#title }));

    await this.#send('POST', `/versions/${id}/publish`, body);
  }

  // The new texts of the board, the published ones too.
  public async listTexts(): Promise<readonly TextEdit[]> {
    const response = await this.#send('GET', '/text-edits');

    return TEXT_LIST.parse(await response.json()).edits;
  }

  // The server takes a body up to a limit, so a long report goes in parts.
  public async sendReport({ texts, url }: PullRequestReport): Promise<void> {
    await Promise.all(
      this.#splitTexts(texts).map(async (part) =>
        this.#send(
          'POST',
          '/text-edits/pull-request',
          this.#toBody(JSON.stringify({ texts: part, url })),
        ),
      ),
    );
  }

  public close(): void {
    this.#calls.abort();
  }

  #splitTexts(texts: readonly ReportedText[]): ReportedText[][] {
    const parts: ReportedText[][] = [];
    let size = Infinity;

    for (const text of texts) {
      const length = Buffer.byteLength(JSON.stringify(text));

      if (size + length > MAX_REPORT_BYTES) {
        parts.push([]);
        size = 0;
      }

      parts.at(-1)?.push(text);
      size += length;
    }

    return parts;
  }

  #toBody(json: string): Blob {
    return new Blob([json], { type: 'application/json' });
  }

  async #send(method: string, path: string, body?: Blob): Promise<Response> {
    return pRetry(async () => this.#sendOnce(method, path, body), {
      minTimeout: FIRST_RETRY_MS,
      retries: RETRIES,
      signal: this.#calls.signal,
    });
  }

  async #sendOnce(method: string, path: string, body?: Blob): Promise<Response> {
    const url = new URL(`${this.#path}${path}`, this.#address);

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
