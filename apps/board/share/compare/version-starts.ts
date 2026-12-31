import type { ConfigFile } from '#share/config-file.ts';
import type { StorybookBuilds } from '#share/storybook-builds.ts';

import { listStorybooks } from '#share/configured-storybooks.ts';

import { findCommitRange } from './scope-commits.ts';

// The nearest commit first, because most of its builds are here already.
export const COMMIT_SCOPES = ['uncommitted', 'commit', 'branch'] as const;

type CommitScope = (typeof COMMIT_SCOPES)[number];

// The folder of the build of each Storybook, by its prefix.
export type BuildFolders = Readonly<Record<string, string>>;

interface BuiltRange {
  readonly before: BuildFolders;
  // Null for the files as they are now.
  readonly now: BuildFolders | null;
}

interface StartOptions {
  readonly builds: StorybookBuilds;
  readonly settings: ConfigFile;
  readonly signal: AbortSignal;
}

// Builds the commits that a scope compares. Null when the repository has no such commit.
export async function buildRange(
  scope: CommitScope,
  { builds, settings, signal }: StartOptions,
): Promise<BuiltRange | null> {
  const { config, folder } = settings;
  const range = await findCommitRange(scope, folder, config.defaultBranch);

  if (range === null) {
    return null;
  }

  async function build(commit: string): Promise<BuildFolders> {
    const install = config.texts?.install ?? [];
    const folders = await builds.buildCommit(listStorybooks(settings), { commit, install, signal });

    return Object.fromEntries(folders);
  }

  const before = await build(range.before);

  return { before, now: range.now === null ? null : await build(range.now) };
}
