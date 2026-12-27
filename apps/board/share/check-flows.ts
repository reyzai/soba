import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtempDisposable, readFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { z } from 'zod';

import type { StorybookApp } from '#share/storybook-builds.ts';

import { toAppEnvironment } from '#share/app-environment.ts';
import { readConfigFile } from '#share/config-file.ts';
import { listStorybooks } from '#share/configured-storybooks.ts';
import { FLOWS, listFlowStates } from '#src/flow.ts';

const STORY_INDEX = z.object({ entries: z.record(z.string(), z.unknown()) });

async function readJsonFile<Schema extends z.ZodType>(
  file: string,
  schema: Schema,
): Promise<z.infer<Schema>> {
  return schema.parse(JSON.parse(await readFile(file, 'utf-8')));
}

// The app has it in its packages.
const STORYBOOK = 'storybook';

// Storybook reads the IDs from the story files, without a build.
async function listStates({ app, prefix }: StorybookApp): Promise<string[]> {
  await using folder = await mkdtempDisposable(path.join(tmpdir(), 'story-index-'));
  const file = path.join(folder.path, 'index.json');

  const storybook = spawn(
    STORYBOOK,
    ['index', '--disable-telemetry', '--loglevel', 'error', '-o', file],
    { cwd: app, env: toAppEnvironment(app), stdio: 'inherit' },
  );

  await once(storybook, 'close');

  const { entries } = await readJsonFile(file, STORY_INDEX);

  return Object.keys(entries).map((id) => `${prefix}/${id}`);
}

const configFile = await readConfigFile();
const { config, folder: configFolder } = configFile;

const [flows, states] = await Promise.all([
  config.flows === undefined ? [] : readJsonFile(path.resolve(configFolder, config.flows), FLOWS),
  Promise.all(listStorybooks(configFile).map(async (storybook) => listStates(storybook))),
]);

const knownStates = new Set(states.flat());

const missingStates = flows.flatMap((flow) =>
  [...listFlowStates(flow).difference(knownStates)].map(
    (id) => `The flow "${flow.name}" names ${id}, and no story has this ID.\n`,
  ),
);

// The address of a flow holds its name.
const repeatedNames = [...Map.groupBy(flows, ({ name }) => name)].flatMap(([name, { length }]) =>
  length > 1 ? [`${length} flows have the name "${name}". Give each one its own.\n`] : [],
);

const problems = [...missingStates, ...repeatedNames];

process.stderr.write(problems.join(''));
process.exitCode = problems.length === 0 ? 0 : 1;
