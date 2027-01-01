import type { ChildProcess } from 'node:child_process';

import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { constants } from 'node:fs';
import { cp, mkdir, mkdtemp, readdir, rename, rm, stat, utimes } from 'node:fs/promises';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import { setTimeout } from 'node:timers/promises';
import pMap from 'p-map';

import packageJson from '#package.json' with { type: 'json' };

import type { SourceOptions } from './hash-sources.ts';
import type { Storybook } from './storybook.ts';

import { toAppEnvironment } from './app-environment.ts';
import { runInTurn } from './build-turn.ts';
import { BUILD_FOLDERS } from './cache-folder.ts';
import { hasFile } from './has-file.ts';
import { hashCommittedSources, hashSources } from './hash-sources.ts';
import { runAndPrintFailure } from './run-command.ts';
import { runProgram } from './run-program.ts';
import { toBuildNodeOptions } from './storybook-addon.ts';
import { withWorktree } from './worktree.ts';

// An app with a Storybook, and how to build it.
export interface StorybookApp extends SourceOptions {
  // The program and its arguments.
  readonly build: readonly [string, ...string[]];
  readonly prefix: string;
}

export interface ShownBuild extends Storybook {
  // The sources have another content now, so a new build follows.
  readonly isOutdated: boolean;
}

// A build of a commit that is not here yet.
interface CommitBuild {
  readonly app: StorybookApp;
  readonly hash: string;
}

interface CommitOptions {
  readonly commit: string;
  // The program and its arguments that install the packages in a new checkout.
  readonly install: readonly string[];
  readonly signal: AbortSignal;
}

interface BuildOptions {
  // The builds that stay beside the newest ones, as folders.
  readonly listNeeded?: (() => Promise<ReadonlySet<string>> | ReadonlySet<string>) | undefined;
  readonly onShow?: ((build: ShownBuild) => void) | undefined;
  // Holds the newest builds of each Storybook. A folder that stays saves the first build of the next run.
  readonly outputFolder: string;
}

// A second command of the same project can still show the build before the newest one.
const KEPT_BUILDS = 2;

// Somebody who waits for a page after a save never waits longer than this for the next build to start.
const LONGEST_REST_MS = 30_000;

// The name goes on with the ID of the process that builds.
const UNFINISHED = /^unfinished-(?<processId>\d+)-/u;

function isRunning(processId: number): boolean {
  try {
    return process.kill(processId, 0);
  } catch {
    return false;
  }
}

// Every built Storybook has both files, the list of its stories and the page that shows one.
async function hasStorybook(folder: string): Promise<boolean> {
  const files = ['iframe.html', 'index.json'].map((name) => path.join(folder, name));
  const findings = await Promise.all(files.map(async (file) => hasFile(file)));

  return findings.every(Boolean);
}

// Another command can take a folder away at any moment.
async function readTime(folder: string): Promise<number> {
  try {
    const { mtimeMs } = await stat(folder);

    return mtimeMs;
  } catch {
    return 0;
  }
}

// Another command, or another version of the addon, gives another build of the same sources.
function toBuildName({ build }: StorybookApp, sources: string): string {
  return createHash('sha256')
    .update(JSON.stringify([packageJson.version, build, sources]))
    .digest('hex');
}

async function hashApp(app: StorybookApp): Promise<string> {
  return toBuildName(app, await hashSources(app));
}

/*
 * The builds of the Storybooks, each with the command of its app. A build runs only when its sources have
 * another content, and its folder has the hash of them as its name. The builds go into a folder of their own,
 * because somebody can fill the folder of an app at the same time.
 */
export class StorybookBuilds {
  // When the last build ended, and how long the builds took since the last wait.
  #builtAt = 0;
  #builtMs = 0;
  // The hash of the sources whose build failed, by prefix. A build can write files of the repository again, and each
  // failure would then start the next build.
  readonly #failed = new Map<string, string>();
  // The folder of the build that shows, by its prefix.
  readonly #folders = new Map<string, string>();
  #isStopped = false;
  // Ends with the last build that somebody asked for.
  #lastBuild: Promise<unknown> = Promise.resolve();
  readonly #listNeeded: BuildOptions['listNeeded'];
  readonly #onShow: BuildOptions['onShow'];
  // The folders of the other commands in the same project.
  readonly #otherFolders: readonly string[];
  readonly #outputFolder: string;
  #running: ChildProcess | undefined;
  // The folder that the running build writes into.
  #unfinished: string | undefined;

  public constructor({ listNeeded, onShow, outputFolder }: BuildOptions) {
    this.#listNeeded = listNeeded;
    this.#onShow = onShow;
    this.#outputFolder = outputFolder;

    this.#otherFolders = BUILD_FOLDERS.flatMap((name) => {
      const folder = path.join(path.dirname(outputFolder), path.basename(name));

      return folder === outputFolder ? [] : [folder];
    });
  }

  // Changes with the files that the builds show.
  public get state(): string {
    return [...this.#folders.values()].join(' ');
  }

  public get storybooks(): readonly Storybook[] {
    return [...this.#folders].map(([prefix, folder]) => ({ folder, prefix }));
  }

  // Waits as long as the builds since the last wait took. While somebody saves all the time, the computer rests too.
  public async waitAfterBuilds(): Promise<void> {
    const restMs = Math.min(this.#builtMs, LONGEST_REST_MS);

    this.#builtMs = 0;
    await setTimeout(Math.max(this.#builtAt + restMs - Date.now(), 0));
  }

  // Builds each app that changed. One that fails keeps no other from its build, and the call then throws
  // after the last one.
  public async buildChanged(apps: readonly StorybookApp[]): Promise<void> {
    const prefixes = new Set(apps.map(({ prefix }) => prefix));
    const failed = new Set<string>();

    async function tryStep({ prefix }: StorybookApp, step: () => Promise<void>): Promise<void> {
      if (!failed.has(prefix) && !(await runAndPrintFailure(step))) {
        failed.add(prefix);
      }
    }

    for (const prefix of this.#folders.keys()) {
      if (!prefixes.has(prefix)) {
        this.#folders.delete(prefix);
      }
    }

    await Promise.all(apps.map(async (app) => tryStep(app, async () => this.#showLast(app))));

    // One build holds up to 3 GB, so the next one waits for it.
    await pMap(apps, async (app) => tryStep(app, async () => this.#buildWhenChanged(app)), {
      concurrency: 1,
    });

    if (failed.size > 0) {
      throw new Error(`No new build of ${[...failed].join(', ')}.`);
    }
  }

  // The folders of a commit's builds, by prefix. The ones that are missing build now, in one checkout. A Storybook
  // that the commit does not have gets no folder.
  public async buildCommit(
    apps: readonly StorybookApp[],
    { commit, install, signal }: CommitOptions,
  ): Promise<ReadonlyMap<string, string>> {
    const folders = new Map<string, string>();
    const missing: CommitBuild[] = [];

    await pMap(apps, async (app) => {
      const hash = toBuildName(app, await hashCommittedSources(app, commit));
      const folder = await this.#findBuild(app.prefix, hash);

      if (folder === undefined) {
        missing.push({ app, hash });
      } else {
        folders.set(app.prefix, folder);
      }
    });

    if (missing.length === 0) {
      return folders;
    }

    await withWorktree({ commit, signal }, async (checkout) => {
      const [program, ...args] = install;

      if (program !== undefined) {
        await runProgram(program, args, { cwd: checkout, env: toAppEnvironment(checkout), signal });
      }

      await pMap(
        missing,
        async ({ app, hash }) => {
          // The path of the app in its repository.
          const place = await runProgram('git', ['rev-parse', '--show-prefix'], { cwd: app.app });
          const folder = path.join(checkout, place);

          if (await hasFile(folder)) {
            folders.set(app.prefix, await this.#build({ ...app, app: folder }, hash));
          }
        },
        { concurrency: 1, signal },
      );
    });

    return folders;
  }

  // Ends the build that runs, and answers once its programs are gone.
  public async stop(): Promise<void> {
    this.#isStopped = true;

    if (this.#running?.pid !== undefined) {
      const closed = once(this.#running, 'close');

      // The program can start others, and they are one group.
      process.kill(-this.#running.pid);
      await closed;
    }

    // The build that ended goes no further, so it leaves its folder.
    if (this.#unfinished !== undefined) {
      await rm(this.#unfinished, { force: true, recursive: true });
    }
  }

  // Shows the build of an earlier run at once, because a new one takes long.
  async #showLast(app: StorybookApp): Promise<void> {
    const { prefix } = app;

    if (this.#folders.has(prefix)) {
      return;
    }

    const [hash, folders] = await Promise.all([hashApp(app), this.#listBuilds(prefix)]);
    const [last] = folders;

    if (last !== undefined && !folders.includes(this.#toFolder(prefix, hash))) {
      this.#show({ folder: last, isOutdated: true, prefix });
    }
  }

  async #buildWhenChanged(app: StorybookApp): Promise<void> {
    const { prefix } = app;
    const hash = await hashApp(app);
    const folder = this.#toFolder(prefix, hash);

    if (this.#folders.get(prefix) === folder) {
      return;
    }

    if (this.#failed.get(prefix) === hash) {
      throw new Error(`The sources of ${prefix} are the same as in the build that failed.`);
    }

    this.#failed.set(prefix, hash);

    const shown = (await this.#findBuild(prefix, hash)) ?? (await this.#build(app, hash));

    this.#failed.delete(prefix);

    const now = new Date();

    // The build that shows is the newest one, also when it is an earlier one again.
    await utimes(shown, now, now);
    this.#show({ folder: shown, isOutdated: false, prefix });

    await this.#removeOld(prefix);
  }

  async #removeOld(prefix: string): Promise<void> {
    const [folders, needed] = await Promise.all([
      this.#listBuilds(prefix),
      this.#listNeeded?.() ?? new Set<string>(),
    ]);

    const old = folders.slice(KEPT_BUILDS).filter((folder) => !needed.has(folder));

    await pMap(old, async (folder) => this.#removeBuild(folder, prefix));
  }

  // Takes the whole folder away at once, because another command can copy it right now.
  async #removeBuild(folder: string, prefix: string): Promise<void> {
    const removed = this.#toFolder(prefix, `unfinished-${String(process.pid)}-${randomUUID()}`);

    try {
      await rename(folder, removed);
    } catch {
      // Another command removed it.
      return;
    }

    await rm(removed, { force: true, recursive: true });
  }

  // The folder of a finished build of these sources. Another command of the project can have it already.
  async #findBuild(prefix: string, hash: string): Promise<string | undefined> {
    const folder = this.#toFolder(prefix, hash);

    if (await hasStorybook(folder)) {
      return folder;
    }

    const sources = this.#otherFolders.map((other) => path.join(other, prefix, hash));
    const areBuilt = await Promise.all(sources.map(async (source) => hasStorybook(source)));
    const source = sources.find((_source, place) => areBuilt[place] === true);

    return source !== undefined && (await this.#copyBuild(source, folder, prefix))
      ? folder
      : undefined;
  }

  // The copy shares its blocks with the original on the disk. Answers false when the original went away meanwhile.
  async #copyBuild(source: string, folder: string, prefix: string): Promise<boolean> {
    await mkdir(path.dirname(folder), { recursive: true });

    const unfinished = await this.#makeUnfinished(prefix);

    try {
      await cp(source, unfinished, { mode: constants.COPYFILE_FICLONE, recursive: true });

      if (!(await hasStorybook(source))) {
        return false;
      }

      await this.#finish(unfinished, folder);

      return true;
    } catch {
      return false;
    } finally {
      await rm(unfinished, { force: true, recursive: true });
    }
  }

  // Two commands of one project can build at the same time, so each build has a folder of its own.
  async #makeUnfinished(prefix: string): Promise<string> {
    return mkdtemp(this.#toFolder(prefix, `unfinished-${String(process.pid)}-`));
  }

  #show(build: ShownBuild): void {
    this.#folders.set(build.prefix, build.folder);
    this.#onShow?.(build);
  }

  #toFolder(prefix: string, name: string): string {
    return path.join(this.#outputFolder, prefix, name);
  }

  // The finished builds, the newest one first.
  async #listBuilds(prefix: string): Promise<readonly string[]> {
    const names = await this.#listNames(prefix);
    const finished = names.filter((name) => !UNFINISHED.test(name));

    const builds = await Promise.all(
      finished.map(async (name) => {
        const folder = this.#toFolder(prefix, name);

        return { folder, time: await readTime(folder) };
      }),
    );

    return builds.toSorted((one, other) => other.time - one.time).map(({ folder }) => folder);
  }

  async #listNames(prefix: string): Promise<readonly string[]> {
    try {
      return await readdir(path.join(this.#outputFolder, prefix));
    } catch {
      return [];
    }
  }

  // One build holds up to 3 GB, so each one waits for the one before.
  async #build(app: StorybookApp, hash: string): Promise<string> {
    const last = this.#lastBuild;
    const end = Promise.withResolvers<null>();

    this.#lastBuild = end.promise;
    await last;

    try {
      // Another command can have built the same while this one waited.
      return await runInTurn(
        async () => (await this.#findBuild(app.prefix, hash)) ?? (await this.#buildNow(app, hash)),
      );
    } finally {
      end.resolve(null);
    }
  }

  // Answers the folder of the new build. It appears at once, so one that is there holds a whole build.
  async #buildNow(app: StorybookApp, hash: string): Promise<string> {
    const { prefix } = app;

    await this.#waitAfterStop();
    await mkdir(this.#toFolder(prefix, ''), { recursive: true });
    await this.#removeAbandoned(prefix);

    const unfinished = await this.#makeUnfinished(prefix);
    const start = Date.now();

    this.#unfinished = unfinished;
    process.stderr.write(`Building ${prefix}.\n`);

    try {
      await this.#runBuild(app, unfinished);

      // After a change in the middle, nobody knows which sources the build has.
      const name = (await hashApp(app)) === hash ? hash : randomUUID();
      const folder = this.#toFolder(prefix, name);

      await this.#finish(unfinished, folder);

      return folder;
    } finally {
      this.#builtAt = Date.now();
      this.#builtMs += this.#builtAt - start;
      await rm(unfinished, { force: true, recursive: true });
    }
  }

  async #runBuild(
    { app, build: [program, ...args], prefix }: StorybookApp,
    outputFolder: string,
  ): Promise<void> {
    // The programs that the build starts take its low priority.
    const build = spawn('nice', ['-n', '19', program, ...args], {
      cwd: app,
      detached: true,
      // Storybook reads both variables. A person can set the first one, and the second one wins over the folder in
      // the arguments.
      env: {
        STORYBOOK_DISABLE_TELEMETRY: '1',
        ...toAppEnvironment(app),
        NODE_OPTIONS: toBuildNodeOptions(),
        SBCONFIG_OUTPUT_DIR: outputFolder,
      },
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    this.#running = build;

    const [output, notes] = await Promise.all([
      text(build.stdout),
      text(build.stderr),
      once(build, 'close'),
    ]);

    this.#running = undefined;
    await this.#waitAfterStop();

    if (build.exitCode !== 0) {
      throw new Error(`${notes}${output}The build of ${prefix} failed.`);
    }

    if (!(await hasStorybook(outputFolder))) {
      throw new Error(
        `The build of ${prefix} ended, and wrote no Storybook into the folder of SBCONFIG_OUTPUT_DIR. A task runner can hide this variable from its tasks. In Turborepo, add it to \`env\` of the task.`,
      );
    }
  }

  // Another command can finish the same build first. Both have the same sources, so its folder stays.
  async #finish(unfinished: string, folder: string): Promise<void> {
    try {
      await rename(unfinished, folder);
    } catch (error) {
      if (!(await hasStorybook(folder))) {
        throw error;
      }
    }
  }

  // Removes what a command left that ended in the middle of a build. A program of that build can still write
  // there. The folder then stays until the next build.
  async #removeAbandoned(prefix: string): Promise<void> {
    const names = await this.#listNames(prefix);

    const abandoned = names.filter((name) => {
      const processId = UNFINISHED.exec(name)?.groups?.['processId'];

      return processId !== undefined && !isRunning(Number(processId));
    });

    await Promise.allSettled(
      abandoned.map(async (name) =>
        rm(this.#toFolder(prefix, name), { force: true, recursive: true }),
      ),
    );
  }

  // The command ends at once after a stop. So it starts no build then, and reports no failure of the
  // build that it ended.
  async #waitAfterStop(): Promise<void> {
    if (this.#isStopped) {
      await Promise.withResolvers<undefined>().promise;
    }
  }
}
