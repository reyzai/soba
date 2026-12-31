import { parseArgs } from 'node:util';
import { z } from 'zod';

import type { Storybook } from './storybook.ts';

import { makeBuildFolder } from './build-folder.ts';
import { PUBLISH_FOLDER } from './cache-folder.ts';
import { COMMANDS } from './commands.ts';
import { findConfigFile, readConfigFile } from './config-file.ts';
import { listStorybooks } from './configured-storybooks.ts';
import { findGitBranch } from './git-branch.ts';
import { openLiveBoard, openNamedBoard } from './open-board.ts';
import { publishStories } from './publish-stories.ts';
import { runAndPrintFailure } from './run-command.ts';
import { findServerAddress } from './server-address.ts';
import { StorybookBuilds } from './storybook-builds.ts';
import { watchBuilds } from './watch-builds.ts';

const STORYBOOK = z
  .string()
  .regex(/^[\w-]+=.+$/u, 'Give each Storybook as <prefix>=<folder>')
  .transform((pair) => {
    const [prefix = ''] = pair.split('=', 1);

    return { folder: pair.slice(prefix.length + 1), prefix };
  });

const COMMAND = z.object({
  board: z.string().optional(),
  server: z.string().optional(),
  storybooks: z
    .array(STORYBOOK)
    .refine(
      (storybooks) => new Set(storybooks.map(({ prefix }) => prefix)).size === storybooks.length,
      'Give each prefix once',
    ),
  watch: z.boolean(),
});

type Command = z.infer<typeof COMMAND>;

function readCommand(): Command {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: COMMANDS.publish.options,
  });

  const command = COMMAND.safeParse({ ...values, storybooks: positionals });

  if (!command.success) {
    throw new Error(command.error.issues.map(({ message }) => message).join('. '));
  }

  return command.data;
}

async function buildStorybooks(): Promise<readonly Storybook[]> {
  const settings = await readConfigFile();
  const outputFolder = await makeBuildFolder(settings.folder, PUBLISH_FOLDER);
  const builds = new StorybookBuilds({ outputFolder });

  await builds.buildChanged(listStorybooks(settings));

  return builds.storybooks;
}

async function publish({ board, server: given, storybooks: built }: Command): Promise<void> {
  const { config } = (await findConfigFile()) ?? {};
  const address = findServerAddress(given, config);
  const storybooks = built.length === 0 ? await buildStorybooks() : built;

  const { name, server } =
    board === undefined
      ? await openLiveBoard({ address, config }, await findGitBranch())
      : await openNamedBoard({ address, config }, board);

  try {
    const { id, uploadedCount } = await publishStories(server, { config, storybooks });

    process.stderr.write(`Published ${id} to ${name}. New files: ${uploadedCount}.\n`);
  } finally {
    // One file that fails ends a run, and leaves the uploads beside it open.
    server.close();
  }
}

async function runCommand(): Promise<void> {
  const command = readCommand();

  if (command.watch && command.storybooks.length === 0) {
    throw new Error('Give the folders to watch as <prefix>=<folder>. Or run `soba share`.');
  }

  if (!command.watch) {
    await publish(command);

    return;
  }

  // A failed upload ends no watch. The next build tries again.
  const uploads = new WritableStream<Date>({
    write: async (): Promise<void> => {
      await runAndPrintFailure(async () => publish(command));
    },
  });

  await watchBuilds(command.storybooks).pipeTo(uploads);
}

if (!(await runAndPrintFailure(runCommand))) {
  process.exitCode = 1;
}
