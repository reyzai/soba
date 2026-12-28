import { z } from 'zod';

import { readOutput, runProgram } from '#share/run-program.ts';

const REPOSITORY = z.object({ nameWithOwner: z.string() });
const SECRETS = z.array(z.object({ name: z.string(), updatedAt: z.coerce.date() }));

export interface GitHubRepository {
  readonly name: string;
  // The time of the last change of each secret.
  readonly secrets: ReadonlyMap<string, Date>;
}

// Answers nothing without `gh`, without a sign-in there, or without a right to see the secrets.
export async function findGitHubRepository(): Promise<GitHubRepository | undefined> {
  try {
    const repository = REPOSITORY.parse(
      JSON.parse(await readOutput('gh', ['repo', 'view', '--json', 'nameWithOwner'])),
    );

    const secrets = SECRETS.parse(
      JSON.parse(
        await readOutput('gh', [
          'secret',
          'list',
          '--repo',
          repository.nameWithOwner,
          '--json',
          'name,updatedAt',
        ]),
      ),
    );

    return {
      name: repository.nameWithOwner,
      secrets: new Map(secrets.map(({ name, updatedAt }) => [name, updatedAt])),
    };
  } catch {
    return undefined;
  }
}

// The program reads the value on its standard input, so no list of processes shows it.
export async function saveGitHubSecret(
  repository: string,
  name: string,
  value: string,
): Promise<void> {
  await runProgram('gh', ['secret', 'set', name, '--repo', repository], {
    cwd: process.cwd(),
    input: value,
  });
}
