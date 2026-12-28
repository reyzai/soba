import type { ChildProcess } from 'node:child_process';

import { spawn } from 'node:child_process';
import { createHash, randomUUID } from 'node:crypto';
import { once } from 'node:events';
import { access, mkdir, mkdtemp, readdir, rename, rm, stat, utimes } from 'node:fs/promises';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import pMap from 'p-map';

import type { SourceOptions } from './hash-sources.ts';
import type { Storybook } from './storybook.ts';

import { toAppEnvironment } from './app-environment.ts';
import { hashSources } from './hash-sources.ts';
import { runAndPrintFailure } from './run-command.ts';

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

interface BuildOptions {
  readonly onShow?: ((build: ShownBuild) => void) | undefined;
  // Holds the newest builds of each Storybook. A folder that stays saves the first build of the next run.
  readonly outputFolder: string;
}

// A second command of the same project can still show the build before the newest one.
const KEPT_BUILDS = 2;

// The name goes on with the ID of the process that builds.
const UNFINISHED = /^unfinished-(?<processId>\d+)-/u;

function isRunning(processId: number): boolean {
  try {
    return process.kill(processId, 0);
  } catch {
    return false;
  }
}

async function hasFile(file: string): Promise<boolean> {
  try {
    await access(file);

    return true;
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

async function hashApp(app: StorybookApp): Promise<string> {
  // Another command gives another build of the same sources.
  return createHash('sha256')
    .update(JSON.stringify([app.build, await hashSources(app)]))
    .digest('hex');
}

/*
 * The builds of the Storybooks, each with the command of its app. A build runs only when its sources have
 * another content, and its folder has the hash of them as its name. The builds go into a folder of their own,
 * because somebody can fill the folder of an app at the same time.
 */
export class StorybookBuilds {
  // The folder of the build that shows, by its prefix.
  readonly #folders = new Map<string, string>();
  #isStopped = false;
  readonly #onShow: BuildOptions['onShow'];
  readonly #outputFolder: string;
  #running: ChildProcess | undefined;

  public constructor({ onShow, outputFolder }: BuildOptions) {
    this.#onShow = onShow;
    this.#outputFolder = outputFolder;
  }

  // Changes with the files that the builds show.
  public get state(): string {
    return [...this.#folders.values()].join(' ');
  }

  public get storybooks(): readonly Storybook[] {
    return [...this.#folders].map(([prefix, folder]) => ({ folder, prefix }));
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

  // Ends the build that runs, and answers once its programs are gone.
  public async stop(): Promise<void> {
    this.#isStopped = true;

    if (this.#running?.pid !== undefined) {
      const closed = once(this.#running, 'close');

      // The program can start others, and they are one group.
      process.kill(-this.#running.pid);
      await closed;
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

    const isBuilt = await hasStorybook(folder);
    const shown = isBuilt ? folder : await this.#build(app, hash);
    const now = new Date();

    // The build that shows is the newest one, also when it is an earlier one again.
    await utimes(shown, now, now);
    this.#show({ folder: shown, isOutdated: false, prefix });

    const folders = await this.#listBuilds(prefix);

    await pMap(folders.slice(KEPT_BUILDS), async (old) =>
      rm(old, { force: true, recursive: true }),
    );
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

  // Answers the folder of the new build. It appears at once, so one that is there holds a whole build.
  async #build(app: StorybookApp, hash: string): Promise<string> {
    const { prefix } = app;

    await this.#waitAfterStop();
    await mkdir(this.#toFolder(prefix, ''), { recursive: true });
    await this.#removeAbandoned(prefix);

    // Two commands of one project can build at the same time, so each build has a folder of its own.
    const unfinished = await mkdtemp(this.#toFolder(prefix, `unfinished-${process.pid}-`));

    process.stderr.write(`Building ${prefix}.\n`);

    try {
      await this.#runBuild(app, unfinished);

      // After a change in the middle, nobody knows which sources the build has.
      const name = (await hashApp(app)) === hash ? hash : randomUUID();
      const folder = this.#toFolder(prefix, name);

      await this.#finish(unfinished, folder);

      return folder;
    } finally {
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
