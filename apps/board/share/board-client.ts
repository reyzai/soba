import { randomUUID } from 'node:crypto';
import { z } from 'zod';

import type { PageUseList } from '#server/page-uses.ts';
import type { ProjectClaim } from '#server/project.ts';
import type { PullRequestReport, ReportedText, TextEdit } from '#server/text-edit.ts';
import type { ReplyDraft, Thread, ThreadPage, ThreadQuery } from '#server/thread.ts';
import type { Looks, NewComparison, ScopeStart } from '#server/version-changes.ts';
import type { CreatedVersion } from '#server/version.ts';

import { PAGE_USE_LIST } from '#server/page-uses.ts';
import { MAX_TEXT_BODY_BYTES, TEXT_EDIT } from '#server/text-edit.ts';
import { THREAD, THREAD_PAGE } from '#server/thread.ts';
import { CREATED_VERSION } from '#server/version.ts';

import type { ServerClientOptions } from './server-client.ts';

import { ServerClient } from './server-client.ts';

const TEXT_LIST = z.object({ edits: z.array(TEXT_EDIT) });
const CHANGED_THREAD = z.object({ thread: THREAD });

// The other half of a body has room for the address of the pull request and for the signs between the texts.
const MAX_REPORT_BYTES = MAX_TEXT_BODY_BYTES / 2;

interface BoardClientOptions extends ServerClientOptions {
  readonly board: string;
  // Only an upload and a deletion need it.
  readonly claim?: ProjectClaim;
  // The git commit of the stories, where the caller knows it.
  readonly commit?: string | undefined;
  // What people call the board. The board of a branch needs none.
  readonly title?: string;
}

// The API of one board.
export class BoardClient {
  readonly #claim: ProjectClaim | undefined;
  readonly #commit: string | undefined;
  readonly #path: string;
  readonly #server: ServerClient;
  readonly #title: string | undefined;

  public constructor({ address, board, claim, commit, headers, title }: BoardClientOptions) {
    this.#claim = claim;
    this.#commit = commit;
    this.#path = `/api/boards/${encodeURIComponent(board)}`;
    this.#server = new ServerClient({ address, headers });
    this.#title = title;
  }

  public async createVersion(files: Readonly<Record<string, string>>): Promise<CreatedVersion> {
    const body = this.#toBody(JSON.stringify({ ...this.#claim, files }));
    const response = await this.#send('POST', '/versions', body);

    return CREATED_VERSION.parse(await response.json());
  }

  public async uploadFile(hash: string, content: Blob): Promise<void> {
    await this.#send('PUT', `/files/${hash}`, content);
  }

  public async publishVersion(id: string): Promise<void> {
    const body = this.#toBody(
      JSON.stringify({ ...this.#claim, commit: this.#commit, title: this.#title }),
    );

    await this.#send('POST', `/versions/${id}/publish`, body);
  }

  // Tells the board with which versions it compares this one.
  public async saveStarts(id: string, starts: readonly ScopeStart[]): Promise<void> {
    await this.#send('PUT', `/versions/${id}/starts`, this.#toBody(JSON.stringify({ starts })));
  }

  public async saveLooks(id: string, looks: Looks): Promise<void> {
    await this.#send('PUT', `/versions/${id}/looks`, this.#toBody(JSON.stringify({ looks })));
  }

  // Tells the board how far the comparison is. Throws a `MissingError` for a server that only takes all looks.
  public async saveComparison(id: string, comparison: NewComparison): Promise<void> {
    await this.#send('PUT', `/versions/${id}/comparison`, this.#toBody(JSON.stringify(comparison)));
  }

  // What the pages used that somebody saw after the last answer. Null for a server from before.
  public async listPageUses(after: number): Promise<PageUseList | null> {
    return this.#server.findJson(`${this.#path}/page-uses?after=${String(after)}`, PAGE_USE_LIST);
  }

  // With its files and its comments.
  public async deleteBoard(): Promise<void> {
    await this.#send('DELETE', '', this.#toBody(JSON.stringify(this.#claim ?? {})));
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

  // One part of the threads, in the order of their creation.
  public async listThreads({ after, status }: ThreadQuery): Promise<ThreadPage> {
    const query = new URLSearchParams({ after: String(after), ...(status && { status }) });

    return this.#server.readJson(`${this.#path}/threads?${query}`, THREAD_PAGE);
  }

  public async addReply(threadId: number, text: string): Promise<Thread> {
    // A repeated request carries the same ID, so the thread gets the reply once.
    const draft: ReplyDraft = { requestId: randomUUID(), text };

    return this.#changeThread('POST', `/${threadId}/comments`, JSON.stringify(draft));
  }

  public async resolveThread(threadId: number): Promise<Thread> {
    return this.#changeThread('PATCH', `/${threadId}`, JSON.stringify({ status: 'resolved' }));
  }

  public close(): void {
    this.#server.close();
  }

  async #changeThread(method: string, path: string, change: string): Promise<Thread> {
    const response = await this.#send(method, `/threads${path}`, this.#toBody(change));

    return CHANGED_THREAD.parse(await response.json()).thread;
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
    return this.#server.send(method, `${this.#path}${path}`, body);
  }
}
