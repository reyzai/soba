import type { Looks } from '#server/version-changes.ts';

import { hasFile } from '#share/has-file.ts';

import type { BuildComparison, BuildPair } from './build-comparison.ts';
import type { SharedVersion } from './shared-versions.ts';

import { readComparedBuild } from './compared-build.ts';

// Enough to tell the versions of one board from each other.
const LOOK_LENGTH = 12;

export interface ComparedVersion extends SharedVersion {
  readonly looks: Looks;
}

async function hasBuilds({ builds }: SharedVersion): Promise<boolean> {
  const findings = await Promise.all(Object.values(builds).map(async (build) => hasFile(build)));

  return findings.every(Boolean);
}

async function listStateIds({ builds }: SharedVersion): Promise<readonly string[]> {
  const storybooks = await Promise.all(
    Object.entries(builds).map(async ([prefix, folder]) => {
      const { storyFiles } = await readComparedBuild(folder);

      return [...storyFiles.keys()].map((id) => `${prefix}/${id}`);
    }),
  );

  return storybooks.flat();
}

function toPairs(before: SharedVersion, now: SharedVersion): readonly BuildPair[] {
  return Object.entries(now.builds).flatMap(([prefix, build]) => {
    const earlier = before.builds[prefix];

    return earlier === undefined || earlier === build
      ? []
      : [{ before: earlier, now: build, prefix }];
  });
}

async function takeLooks(
  comparison: BuildComparison,
  missing: ReadonlySet<string>,
  [before, now]: readonly [ComparedVersion, SharedVersion],
): Promise<Looks> {
  const pairs = toPairs(before, now);

  const { changedIds } =
    pairs.length === 0 ? { changedIds: [] } : await comparison.compare(pairs, () => undefined);

  const changed = new Set(changedIds);

  return Object.fromEntries(
    Object.entries(before.looks).filter(([id]) => missing.has(id) && !changed.has(id)),
  );
}

/*
 * Gives each state of the version the look that it has in one of the earlier versions, or a new look. So two versions
 * that nobody compared with each other can still tell what differs.
 */
export async function findLooks(
  comparison: BuildComparison,
  version: SharedVersion,
  earlier: readonly ComparedVersion[],
): Promise<Looks> {
  const missing = new Set(await listStateIds(version));
  const looks: Record<string, string> = {};

  async function compareNext([next, ...others]: readonly ComparedVersion[]): Promise<void> {
    if (next === undefined || missing.size === 0) {
      return;
    }

    if (await hasBuilds(next)) {
      const found = await takeLooks(comparison, missing, [next, version]);

      Object.assign(looks, found);

      for (const id of Object.keys(found)) {
        missing.delete(id);
      }
    }

    await compareNext(others);
  }

  await compareNext(earlier);

  for (const id of missing) {
    looks[id] = version.id.slice(0, LOOK_LENGTH);
  }

  return looks;
}
