import { createInterface } from 'node:readline';
import { z } from 'zod';

import type { ListedProject } from '#server/project.ts';

import { LISTED_PROJECT } from '#server/project.ts';

import { openAccessSession } from './access.ts';
import { readConfigFile } from './config-file.ts';
import { requireRepositories } from './project-claim.ts';
import { runAndPrintFailure } from './run-command.ts';
import { readServerAddress } from './server-address.ts';
import { ServerClient } from './server-client.ts';
import { signIn } from './sign-in.ts';

const PROJECTS = z.object({ projects: z.array(LISTED_PROJECT) });

async function askPerson(question: string): Promise<boolean> {
  process.stderr.write(question);

  const lines = createInterface({ input: process.stdin });
  const answer = await lines[Symbol.asyncIterator]().next();

  lines.close();

  return answer.done !== true && /^y(?:es)?$/iu.test(answer.value.trim());
}

async function requireProject(server: ServerClient, id: string): Promise<ListedProject> {
  const { projects } = await server.readJson('/api/projects', PROJECTS);
  const project = projects.find((listed) => listed.id === id);

  if (project === undefined) {
    throw new Error(`The server has no project ${id}. The first publish makes it.`);
  }

  return project;
}

// Lets a moved repository publish to its project from its new address too.
async function linkRepository(): Promise<void> {
  const { config } = await readConfigFile();
  const { project: id } = config;

  if (id === undefined) {
    throw new Error('Set `project` in soba.config.json. It says which project to link to.');
  }

  const [repository] = await requireRepositories();
  const address = readServerAddress(config);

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

  await server.send('POST', `/api/projects/${id}/repositories`, link);
  process.stderr.write('Linked.\n');
}

if (!(await runAndPrintFailure(linkRepository))) {
  process.exitCode = 1;
}
