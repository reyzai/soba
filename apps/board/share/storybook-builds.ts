import type { ChildProcess } from 'node:child_process';

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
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

/*
 * The builds of the Storybooks, each with the command of its app. A build runs only when its sources have
 * another content. The builds go into a folder of their own, because somebody can fill the folder of an app
 * at the same time.
 */
export class StorybookBuilds {
  readonly #apps: readonly StorybookApp[];
  readonly #builtHashes = new Map<string, string>();
  #isStopped = false;
  readonly #outputFolder: string;
  #running: ChildProcess | undefined;

  public constructor(apps: readonly StorybookApp[], outputFolder: string) {
    this.#apps = apps;
    this.#outputFolder = outputFolder;
  }

  // Changes with the files that the builds show.
  public get state(): string {
    return [...this.#builtHashes.values()].join(' ');
  }

  public get storybooks(): readonly Storybook[] {
    return this.#apps.map(({ prefix }) => ({ folder: this.#toOutputFolder(prefix), prefix }));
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
    const hash = await hashSources(app);

    if (this.#builtHashes.get(app.prefix) !== hash) {
      await this.#build(app);
      this.#builtHashes.set(app.prefix, hash);
    }
  }

  async #build({ app, build: [program, ...args], prefix }: StorybookApp): Promise<void> {
    await this.#waitAfterStop();

    const outputFolder = this.#toOutputFolder(prefix);

    await mkdir(outputFolder, { recursive: true });
    process.stderr.write(`Building ${prefix}.\n`);

    const build = spawn(program, args, {
      cwd: app,
      detached: true,
      // Storybook reads this variable, and it wins over the folder in the arguments.
      env: { ...toAppEnvironment(app), SBCONFIG_OUTPUT_DIR: outputFolder },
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
      throw new Error(`${notes}${output}The build failed, so nothing is published.`);
    }
  }

  // The command ends at once after a stop. So it starts no build then, and reports no failure of the
  // build that it ended.
  async #waitAfterStop(): Promise<void> {
    if (this.#isStopped) {
      await Promise.withResolvers<undefined>().promise;
    }
  }

  #toOutputFolder(prefix: string): string {
    return path.join(this.#outputFolder, prefix);
  }
}
