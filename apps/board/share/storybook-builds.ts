import type { ChildProcess } from 'node:child_process';

import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { env } from 'node:process';
import { text } from 'node:stream/consumers';
import pMap from 'p-map';
import { z } from 'zod';

import type { Storybook } from './storybook.ts';

import { readOutput } from './run-program.ts';

// The folder that a build fills in its output folder.
const BUILT_FOLDER = 'storybook-static';

const TASK = z.object({ directory: z.string(), hash: z.string(), taskId: z.string() });
const PLAN = z.object({ tasks: z.array(TASK) });

type Plan = z.infer<typeof PLAN>;

export interface StorybookTask {
  // The task of Turborepo that builds it, such as `web#storybook:build`.
  readonly buildTask: string;
  readonly prefix: string;
}

/*
 * The builds of the Storybooks, as tasks of Turborepo. The hash of a task covers each file that its
 * build reads, also in other packages. So a build runs only when its hash is a new one. The builds go
 * into a folder of their own, because `bun run start` can fill the folder of an app at the same time.
 */
export class StorybookBuilds {
  readonly #builtHashes = new Map<string, string>();
  #isStopped = false;
  readonly #outputFolder: string;
  #running: ChildProcess | undefined;
  readonly #tasks: readonly StorybookTask[];

  public constructor(tasks: readonly StorybookTask[], outputFolder: string) {
    this.#outputFolder = outputFolder;
    this.#tasks = tasks;
  }

  // Changes with the files that the builds show.
  public get state(): string {
    return [...this.#builtHashes.values()].join(' ');
  }

  public get storybooks(): readonly Storybook[] {
    return this.#tasks.map(({ prefix }) => ({
      folder: path.join(this.#toOutputFolder(prefix), BUILT_FOLDER),
      prefix,
    }));
  }

  // The folder of each package that a build reads.
  public async findSourceFolders(): Promise<string[]> {
    const { tasks } = await this.#readPlan();

    return [...new Set(tasks.map(({ directory }) => path.resolve(directory)))];
  }

  public async buildChanged(): Promise<void> {
    const { tasks } = await this.#readPlan();
    const hashes = new Map(tasks.map(({ hash, taskId }) => [taskId, hash]));

    const changed = this.#tasks.filter(
      ({ buildTask }) => this.#builtHashes.get(buildTask) !== hashes.get(buildTask),
    );

    // One build holds up to 3 GB, so the next one waits for it.
    await pMap(
      changed,
      async (task) => {
        await this.#build(task);
        this.#builtHashes.set(task.buildTask, hashes.get(task.buildTask) ?? '');
      },
      { concurrency: 1 },
    );
  }

  // Ends the build that runs, and answers once its programs are gone.
  public async stop(): Promise<void> {
    this.#isStopped = true;

    if (this.#running !== undefined) {
      this.#running.kill();
      await once(this.#running, 'close');
    }
  }

  async #readPlan(): Promise<Plan> {
    const names = this.#tasks.map(({ buildTask }) => buildTask);
    const plan = await readOutput('turbo', ['run', ...names, '--dry=json']);

    if (plan === '') {
      throw new Error(`Turborepo cannot run ${names.join(' and ')}.`);
    }

    return PLAN.parse(JSON.parse(plan));
  }

  async #build({ buildTask, prefix }: StorybookTask): Promise<void> {
    await this.#waitAfterStop();

    const outputFolder = this.#toOutputFolder(prefix);

    await mkdir(outputFolder, { recursive: true });
    process.stderr.write(`Building ${buildTask}.\n`);

    // The packages that a Storybook reads build before it, one at a time too.
    const build = spawn(
      'turbo',
      ['run', buildTask, '--concurrency=1', '--output-logs=errors-only'],
      { env: { ...env, OUTPUT_DIR: outputFolder }, stdio: ['ignore', 'pipe', 'pipe'] },
    );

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
