import { createInterface } from 'node:readline';
import { parseArgs } from 'node:util';

import type { ListedProject } from '#server/project.ts';

import { PROJECT_LIST } from '#server/project.ts';

import type { Repository } from './repository.ts';

import { openAccessSession } from './access.ts';
import { COMMANDS } from './commands.ts';
import { readConfigFile } from './config-file.ts';
import { requireRepositories } from './project-claim.ts';
import { parseRepository } from './repository.ts';
import { runAndPrintFailure } from './run-command.ts';
import { findServerAddress } from './server-address.ts';
import { ServerClient } from './server-client.ts';
import { signIn } from './sign-in.ts';

const CREATED = 201;

async function askPerson(question: string): Promise<boolean> {
  process.stderr.write(question);

  const lines = createInterface({ input: process.stdin });
  const answer = await lines[Symbol.asyncIterator]().next();

  lines.close();

  return answer.done !== true && /^y(?:es)?$/iu.test(answer.value.trim());
}

async function requireProject(server: ServerClient, id: string): Promise<ListedProject> {
  const { projects } = await server.readJson('/api/projects', PROJECT_LIST);
  const project = projects.find((listed) => listed.id === id);

  if (project === undefined) {
    throw new Error(`The server has no project ${id}. The first publish makes it.`);
  }

  return project;
}

// The address that the person gives, such as the one that CI cloned from, or the one of this clone.
async function findRepository(url: string | undefined): Promise<Repository> {
  if (url !== undefined) {
    return parseRepository(url);
  }

  const [repository] = await requireRepositories();

  return repository;
}

// Lets a moved repository publish to its project from its new address too.
async function linkRepository(): Promise<void> {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: COMMANDS.link.options,
  });

  const { config } = await readConfigFile();
  const { project: id } = config;

  if (id === undefined) {
    throw new Error('Set `project` in soba.config.json. It says which project to link to.');
  }

  const repository = await findRepository(positionals[0]);
  const address = findServerAddress(values.server, config);

  await signIn(address);

  const { headers, personId } = await openAccessSession(address);

  if (personId === undefined) {
    throw new Error('Only a person links a repository, and CI cannot.');
  }

  const server = new ServerClient({ address, headers });
  const { name } = await requireProject(server, id);

  process.stderr.write(
    `This lets the repository ${repository.name} publish to the project “${name}” (${id}) on ${address}.\n`,
  );

  if (!(await askPerson('Link it? (y/N) '))) {
    process.stderr.write('Nothing changed.\n');

    return;
  }

  const link = new Blob([JSON.stringify({ repository: repository.hash })], {
    type: 'application/json',
  });

  const { status } = await server.send('POST', `/api/projects/${id}/repositories`, link);

  process.stderr.write(status === CREATED ? 'Linked.\n' : 'It was linked already.\n');
}

if (!(await runAndPrintFailure(linkRepository))) {
  process.exitCode = 1;
}
