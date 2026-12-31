import { readOutput } from '#share/run-program.ts';

export interface CommitRange {
  readonly before: string;
  // Null for the files as they are now.
  readonly now: string | null;
}

async function findCommit(folder: string, name: string): Promise<string | null> {
  const commit = await readOutput(
    'git',
    ['rev-parse', '--verify', '--quiet', `${name}^{commit}`],
    folder,
  );

  return commit === '' ? null : commit;
}

// Where the branch left the default branch. The remote has the newest one, and a new repository has no remote.
async function findBranchStart(folder: string, defaultBranch: string): Promise<string | null> {
  const main =
    (await findCommit(folder, `refs/remotes/origin/${defaultBranch}`)) ??
    (await findCommit(folder, `refs/heads/${defaultBranch}`));

  const start = main === null ? '' : await readOutput('git', ['merge-base', 'HEAD', main], folder);

  return start === '' ? null : start;
}

// The commits that a scope of the changes compares. Null when the repository has no such commit.
export async function findCommitRange(
  scope: 'branch' | 'commit' | 'uncommitted',
  folder: string,
  defaultBranch: string,
): Promise<CommitRange | null> {
  const head = await findCommit(folder, 'HEAD');

  if (scope === 'branch') {
    const start = await findBranchStart(folder, defaultBranch);

    return start === null ? null : { before: start, now: null };
  }

  if (scope === 'uncommitted') {
    return head === null ? null : { before: head, now: null };
  }

  const parent = await findCommit(folder, 'HEAD~1');

  return parent === null ? null : { before: parent, now: head };
}
