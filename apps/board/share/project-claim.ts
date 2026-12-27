import type { Config } from '@soba/config';

import type { ProjectClaim } from '#server/project.ts';

import { MAX_REPOSITORIES } from '#server/project.ts';

import type { Repository } from './repository.ts';

import { listRepositories } from './repository.ts';

// The first one is the repository itself, and the others are what this clone knows too.
export async function requireRepositories(): Promise<readonly [Repository, ...Repository[]]> {
  const [first, ...others] = await listRepositories();

  if (first === undefined) {
    throw new Error(
      'Soba tells two repositories apart by their Git remotes. This one has no remote, and no first commit either: it is new, or a shallow clone. Run `git remote add origin <address>`, and try again.',
    );
  }

  return [first, ...others];
}

// What an upload says about its project and its repository.
export async function readProjectClaim(config: Config | undefined): Promise<ProjectClaim> {
  const isProject = config?.project !== undefined;
  const repositories = isProject ? await requireRepositories() : await listRepositories();
  const claim = { repositories: repositories.slice(0, MAX_REPOSITORIES).map(({ hash }) => hash) };

  if (config?.project === undefined) {
    return claim;
  }

  const { commands, defaultBranch, name, project: id, symbol } = config;

  return {
    ...claim,
    project: { defaultBranch, id, name, publishCommand: commands.publish, symbol },
  };
}
