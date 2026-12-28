import { SERVER_ADDRESS } from '@soba/config';
import { parseArgs } from 'node:util';
import { z } from 'zod';

import { findConfigFile } from './config-file.ts';
import { findGitBranch } from './git-branch.ts';
import { openLiveBoard, openNamedBoard } from './open-board.ts';
import { publishStories } from './publish-stories.ts';
import { runAndPrintFailure } from './run-command.ts';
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
  server: z.string({ error: 'Give the server: --server https://<host>' }).pipe(SERVER_ADDRESS),
  storybooks: z
    .array(STORYBOOK)
    .min(1, 'Give one or more Storybooks as <prefix>=<folder>')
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
    options: {
      board: { type: 'string' },
      server: { type: 'string' },
      watch: { default: false, type: 'boolean' },
    },
  });

  const command = COMMAND.safeParse({ ...values, storybooks: positionals });

  if (!command.success) {
    throw new Error(command.error.issues.map(({ message }) => message).join('. '));
  }

  return command.data;
}

async function publish({ board, server: address, storybooks }: Command): Promise<void> {
  const { config } = (await findConfigFile()) ?? {};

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
