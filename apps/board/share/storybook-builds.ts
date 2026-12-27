import type { ChildProcess } from 'node:child_process';

import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { once } from 'node:events';
import { mkdir, readdir, rename, rm } from 'node:fs/promises';
import path from 'node:path';
import { text } from 'node:stream/consumers';
import pMap from 'p-map';

import type { SourceOptions } from './hash-sources.ts';
import type { Storybook } from './storybook.ts';

import { toAppEnvironment } from './app-environment.ts';
import { hashSources } from './hash-sources.ts';

// An app with a Storybook, and how to build it.
export interface StorybookApp extends SourceOptions {
  // The program and its arguments.
  readonly build: readonly [string, ...string[]];
  readonly prefix: string;
}

interface BuildOptions {
  readonly onBuild?: ((storybook: Storybook) => void) | undefined;
  // Holds the newest build of each Storybook. A folder that stays saves the first build of the next run.
  readonly outputFolder: string;
}

async function listNames(folder: string): Promise<string[]> {
  try {
    return await readdir(folder);
  } catch {
    return [];
  }
}

/*
 * The builds of the Storybooks, each with the command of its app. A build runs only when its sources have
 * another content, and its folder has the hash of them as its name. The builds go into a folder of their own,
 * because somebody can fill the folder of an app at the same time.
 */
export class StorybookBuilds {
  readonly #apps: readonly StorybookApp[];
  // The folder of the newest build, by its prefix.
  readonly #folders = new Map<string, string>();
  #isStopped = false;
  readonly #onBuild: BuildOptions['onBuild'];
  readonly #outputFolder: string;
  #running: ChildProcess | undefined;

  public constructor(apps: readonly StorybookApp[], { onBuild, outputFolder }: BuildOptions) {
    this.#apps = apps;
    this.#onBuild = onBuild;
    this.#outputFolder = outputFolder;
  }

  // Changes with the files that the builds show.
  public get state(): string {
    return [...this.#folders.values()].join(' ');
  }

  public get storybooks(): readonly Storybook[] {
    return [...this.#folders].map(([prefix, folder]) => ({ folder, prefix }));
  }

  public async buildChanged(): Promise<void> {
    // One build holds up to 3 GB, so the next one waits for it.
    await pMap(this.#apps, async (app) => this.#buildWhenChanged(app), { concurrency: 1 });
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

  async #buildWhenChanged(app: StorybookApp): Promise<void> {
    const { prefix } = app;
    const builds = path.join(this.#outputFolder, prefix);

    // Another command gives another build of the same sources.
    const hash = createHash('sha256')
      .update(JSON.stringify([app.build, await hashSources(app)]))
      .digest('hex');

    const folder = path.join(builds, hash);

    if (this.#folders.get(prefix) === folder) {
      return;
    }

    const names = await listNames(builds);

    if (!names.includes(hash)) {
      await this.#build(app, folder);
    }

    this.#folders.set(prefix, folder);
    this.#onBuild?.({ folder, prefix });

    const oldNames = names.filter((name) => name !== hash);

    await pMap(oldNames, async (name) =>
      rm(path.join(builds, name), { force: true, recursive: true }),
    );
  }

  // The folder appears at once, so one that is there holds a whole build.
  async #build(
    { app, build: [program, ...args], prefix }: StorybookApp,
    folder: string,
  ): Promise<void> {
    await this.#waitAfterStop();

    const unfinished = path.join(path.dirname(folder), 'unfinished');

    await rm(unfinished, { force: true, recursive: true });
    await mkdir(unfinished, { recursive: true });
    process.stderr.write(`Building ${prefix}.\n`);

    // The programs that the build starts take its low priority.
    const build = spawn('nice', ['-n', '19', program, ...args], {
      cwd: app,
      detached: true,
      // Storybook reads this variable, and it wins over the folder in the arguments.
      env: { ...toAppEnvironment(app), SBCONFIG_OUTPUT_DIR: unfinished },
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
      throw new Error(`${notes}${output}The build failed.`);
    }

    await rename(unfinished, folder);
  }

  // The command ends at once after a stop. So it starts no build then, and reports no failure of the
  // build that it ended.
  async #waitAfterStop(): Promise<void> {
    if (this.#isStopped) {
      await Promise.withResolvers<undefined>().promise;
    }
  }
}
