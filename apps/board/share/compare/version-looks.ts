import pMap from 'p-map';

import type { Looks } from '#server/version-changes.ts';

import { UNKNOWN_LOOK } from '#server/version-changes.ts';
import { hasFile } from '#share/has-file.ts';

import type { BuildComparison } from './build-comparison.ts';
import type { SharedVersion } from './shared-versions.ts';

// Enough to tell the versions of one board from each other.
const LOOK_LENGTH = 12;

// The end of a look that stands only on the imports of the page. Once somebody sees the page, a run finds a better one.
const GUESS = '?';

type Answer = 'changed' | 'same' | 'unchecked';

async function hasBuilds({ builds }: SharedVersion): Promise<boolean> {
  const findings = await Promise.all(Object.values(builds).map(async (build) => hasFile(build)));

  return findings.every(Boolean);
}

function isMissing(look: string | undefined): boolean {
  return look === undefined || look === UNKNOWN_LOOK || look.endsWith(GUESS);
}

function toPrefix(id: string): string {
  return id.split('/', 1)[0] ?? '';
}

/*
 * Gives each state of each version the look that it has in one of the earlier versions, or a new look. So two versions
 * that nobody compared with each other can still tell what differs.
 */
export class VersionLooks {
  readonly #comparison: BuildComparison;

  public constructor(comparison: BuildComparison) {
    this.#comparison = comparison;
  }

  // `chain` has the first version first. Answers the versions that got a look.
  public async findLooks(
    chain: readonly SharedVersion[],
    signal: AbortSignal,
  ): Promise<readonly SharedVersion[]> {
    const findings = await Promise.all(
      chain.map(async (version) =>
        version.looks === null || (await hasBuilds(version)) ? [version] : [],
      ),
    );

    const earlier: SharedVersion[] = [];
    const found: SharedVersion[] = [];

    // A later version takes a look from an earlier one.
    await pMap(
      findings.flat(),
      async (version) => {
        const looks = await this.#findLooks(version, earlier);

        // The nearest version has the most in common with the next one.
        earlier.unshift({ ...version, looks: { ...version.looks, ...looks } });

        if (version.looks === null || Object.keys(looks).length > 0) {
          found.push(...earlier.slice(0, 1));
        }
      },
      { concurrency: 1, signal },
    );

    return found;
  }

  // The looks that the version does not have yet. A page that somebody saw since then can have one now.
  async #findLooks(version: SharedVersion, earlier: readonly SharedVersion[]): Promise<Looks> {
    const lists = await Promise.all(
      Object.entries(version.builds).map(async ([prefix, folder]) =>
        this.#comparison.listIds(prefix, folder),
      ),
    );

    const missing = lists.flat().filter((id) => isMissing(version.looks?.[id]));

    if (missing.length === 0) {
      return {};
    }

    const answers = await pMap(earlier, async (other) => this.#compare(other, version), {
      concurrency: 1,
    });

    return Object.fromEntries(
      missing.map((id) => {
        const findings = answers.flatMap((answer, place) => {
          const look = earlier[place]?.looks?.[id];

          return look === undefined ? [] : [{ answer: answer(id), look }];
        });

        const same = findings.find(({ answer }) => answer === 'same');

        // A change since a near version is one since an earlier version too.
        const isUnknown =
          findings.some(({ answer }) => answer === 'unchecked') &&
          findings.every(({ answer }) => answer !== 'changed');

        const isGuess =
          findings.some(({ answer }) => answer === 'changed') && !this.#comparison.isSeen(id);

        const ownLook = `${version.id.slice(0, LOOK_LENGTH)}${isGuess ? GUESS : ''}`;

        return [id, same?.look ?? (isUnknown ? UNKNOWN_LOOK : ownLook)];
      }),
    );
  }

  async #compare(before: SharedVersion, now: SharedVersion): Promise<(id: string) => Answer> {
    const prefixes = Object.keys(now.builds);

    const changes = await pMap(
      prefixes,
      async (prefix) => {
        const first = before.builds[prefix];
        const last = now.builds[prefix];

        return first === undefined || last === undefined || first === last
          ? undefined
          : this.#comparison.compare({ before: first, now: last, prefix });
      },
      { concurrency: 1 },
    );

    const byPrefix = new Map(prefixes.map((prefix, place) => [prefix, changes[place]]));

    return (id) => {
      const found = byPrefix.get(toPrefix(id));

      if (found?.changedIds.has(id) === true) {
        return 'changed';
      }

      return found?.uncheckedIds.has(id) === true ? 'unchecked' : 'same';
    };
  }
}
