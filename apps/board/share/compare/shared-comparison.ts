import { isDeepStrictEqual } from 'node:util';
import pMap from 'p-map';

import type { ScopeStart } from '#server/version-changes.ts';
import type { BoardClient } from '#share/board-client.ts';

import { printLine } from '#share/print-line.ts';
import { uploadVersion } from '#share/publish-stories.ts';

import type { PublishedBranch, SharedChangesOptions } from './shared-changes.ts';
import type { SharedVersion } from './shared-versions.ts';
import type { BuildFolders } from './version-starts.ts';

import { BuildComparison } from './build-comparison.ts';
import { ComparisonReport } from './comparison-report.ts';
import { findQuestionTime } from './question-time.ts';
import { syncUses } from './sync-uses.ts';
import { VersionLooks } from './version-looks.ts';
import { buildRange, COMMIT_SCOPES } from './version-starts.ts';

interface RunControl {
  readonly onProblem: (problem: string) => void;
  readonly signal: AbortSignal;
}

// One comparison of a published version with the moments before it. The board gets each part as soon as it is there.
export class SharedComparison {
  readonly #control: RunControl;
  // The versions of the starts, the first one first.
  readonly #earlier: SharedVersion[] = [];
  readonly #options: SharedChangesOptions;
  readonly #published: PublishedBranch;
  readonly #starts: ScopeStart[] = [];
  readonly #used = new Set<string>();

  public constructor(
    options: SharedChangesOptions,
    published: PublishedBranch,
    control: RunControl,
  ) {
    this.#control = control;
    this.#options = options;
    this.#published = published;
  }

  public async run(): Promise<void> {
    const { board, id } = this.#published;
    const { versions } = this.#options;
    const shown = versions.findVersion(board, id);

    if (shown === undefined) {
      return;
    }

    const last = versions.findCompared(board, id);

    await using report = new ComparisonReport(shown.looks === null ? [id] : [], async (request) =>
      this.#send(request),
    );

    this.#protectBuilds(shown);

    if (last !== undefined) {
      this.#protectBuilds(last);
    }

    await this.#tryStep(async () => this.#addQuestion());

    // Each commit can fail alone, such as an old one that does not build here.
    await pMap(
      COMMIT_SCOPES,
      async (scope) => this.#tryStep(async () => this.#addCommits(scope, shown)),
      { concurrency: 1 },
    );

    this.#releaseBuilds();

    await this.#tryStep(async () => {
      try {
        await this.#saveLooks({ last, report, shown });
      } catch (error) {
        if (!this.#control.signal.aborted) {
          await report.fail();
        }

        throw error;
      }
    });
  }

  async #tryStep(step: () => Promise<void>): Promise<void> {
    if (this.#control.signal.aborted) {
      return;
    }

    try {
      await step();
    } catch (error) {
      this.#control.onProblem(error instanceof Error ? error.message : String(error));
    }
  }

  async #addQuestion(): Promise<void> {
    const { questionFolder, versions } = this.#options;
    const time = await findQuestionTime(questionFolder);
    const before = time === null ? undefined : versions.findShown(this.#published.board, time);

    if (before !== undefined) {
      await this.#addStart('question', before, null);
    }
  }

  async #addCommits(scope: (typeof COMMIT_SCOPES)[number], shown: SharedVersion): Promise<void> {
    const { builds } = this.#options;
    const { signal } = this.#control;
    const range = await buildRange(scope, { builds, settings: this.#published.settings, signal });

    if (range !== null) {
      const before = await this.#uploadBuilds(shown, range.before);
      const now = range.now === null ? null : await this.#uploadBuilds(shown, range.now);

      await this.#addStart(scope, before, now);
    }
  }

  async #addStart(
    scope: ScopeStart['scope'],
    before: SharedVersion,
    now: SharedVersion | null,
  ): Promise<void> {
    const { id } = this.#published;

    for (const version of now === null ? [before] : [now, before]) {
      this.#protectBuilds(version);

      if (version.id !== id && !this.#earlier.some((other) => other.id === version.id)) {
        this.#earlier.unshift(version);
      }
    }

    this.#starts.push({ before: before.id, now: now?.id ?? null, scope });

    await this.#send(async (server) => server.saveStarts(id, this.#starts));
  }

  #protectBuilds({ builds }: SharedVersion): void {
    for (const folder of Object.values(builds)) {
      this.#used.add(folder);
      this.#options.needed.add(folder);
    }
  }

  // A comparison that a newer version stopped does not know all of its builds.
  #releaseBuilds(): void {
    const { needed } = this.#options;

    for (const folder of this.#control.signal.aborted ? [] : needed.difference(this.#used)) {
      needed.delete(folder);
    }
  }

  // The board shows the pages of a commit beside its own, so it needs them too.
  async #uploadBuilds(shown: SharedVersion, builds: BuildFolders): Promise<SharedVersion> {
    if (isDeepStrictEqual(builds, shown.builds)) {
      return shown;
    }

    const { board, settings } = this.#published;
    const { versions } = this.#options;
    const storybooks = Object.entries(builds).map(([prefix, folder]) => ({ folder, prefix }));

    const { id } = await this.#send(async (server) =>
      uploadVersion(server, { config: settings.config, storybooks }),
    );

    const { looks = null, publishedAt = null } = versions.findVersion(board, id) ?? {};
    const version = { board, builds, id, looks, publishedAt };

    await versions.save(version);

    return version;
  }

  async #saveLooks({
    last,
    report,
    shown,
  }: {
    readonly last: SharedVersion | undefined;
    readonly report: ComparisonReport;
    readonly shown: SharedVersion;
  }): Promise<void> {
    const { uses, versions } = this.#options;
    const chain = [...this.#earlier, shown];

    // The answers of the other versions count only beside these.
    await this.#sendLooks(chain);

    await this.#readUses();

    const comparison = new BuildComparison((prefix) => uses.read(prefix));

    const compared = await new VersionLooks(comparison).findLooks(
      last === undefined ? chain : [last, ...chain],
      this.#control.signal,
    );

    // A step that comes after the whole answer would take its place.
    await report[Symbol.asyncDispose]();
    await pMap(compared, async (version) => versions.save(version), { concurrency: 1 });
    await this.#sendLooks(compared);

    printLine('The board shows what changed.');
  }

  async #readUses(): Promise<void> {
    await this.#send(async (server) => syncUses(server, this.#published.board, this.#options.uses));
  }

  async #sendLooks(versions: readonly SharedVersion[]): Promise<void> {
    await this.#send(async (server) => {
      await pMap(
        versions,
        async ({ id, looks }) => (looks === null ? undefined : server.saveLooks(id, looks)),
        { concurrency: 1, signal: this.#control.signal },
      );
    });
  }

  async #send<Answer>(request: (server: BoardClient) => Promise<Answer>): Promise<Answer> {
    const server = await this.#published.openBoard();

    try {
      return await request(server);
    } finally {
      server.close();
    }
  }
}
