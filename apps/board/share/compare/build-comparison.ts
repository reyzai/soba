import type { CodeChanges, PageUse } from '#share/code-changes.ts';

import { findCodeChanges } from '#share/code-changes.ts';

import type { ComparedBuild } from './compared-build.ts';

import { readComparedBuild } from './compared-build.ts';

// Two builds of one Storybook.
export interface BuildPair {
  readonly before: string;
  readonly now: string;
  readonly prefix: string;
}

// By the ID of the story.
export type PageUses = ReadonlyMap<string, PageUse>;

// Finds the states whose code differs in two builds. It opens no page, so it takes about a second.
export class BuildComparison {
  readonly #builds = new Map<string, Promise<ComparedBuild>>();
  readonly #readSaved: (prefix: string) => PageUses;
  readonly #uses = new Map<string, PageUses>();

  // Takes what the pages of a Storybook used while somebody looked at them.
  public constructor(readUses: (prefix: string) => PageUses) {
    this.#readSaved = readUses;
  }

  // The IDs are the ones of the board. Code that nearly every page needs has the prefix of its Storybook as its ID.
  public async compare({
    before,
    now,
    prefix,
  }: BuildPair): Promise<Pick<CodeChanges, 'changedIds' | 'uncheckedIds'>> {
    const [first, last] = await Promise.all([this.#open(before), this.#open(now)]);
    const changes = findCodeChanges({ before: first, now: last }, this.#readUses(prefix));

    return {
      changedIds: new Set([
        ...[...changes.changedIds].map((id) => `${prefix}/${id}`),
        ...(changes.isSharedChanged ? [prefix] : []),
      ]),
      uncheckedIds: new Set([...changes.uncheckedIds].map((id) => `${prefix}/${id}`)),
    };
  }

  // Whether somebody saw the page, so its answer is more than a guess. Shared code has no page.
  public isSeen(id: string): boolean {
    const [prefix = '', story] = id.split('/', 2);

    return story === undefined || this.#readUses(prefix).has(story);
  }

  // The IDs of the states of a build, and the one of its shared code.
  public async listIds(prefix: string, folder: string): Promise<readonly string[]> {
    const { storyFiles } = await this.#open(folder);

    return [prefix, ...[...storyFiles.keys()].map((id) => `${prefix}/${id}`)];
  }

  // The same pages for the whole comparison, also while new ones come in.
  #readUses(prefix: string): PageUses {
    const uses = this.#uses.get(prefix) ?? this.#readSaved(prefix);

    this.#uses.set(prefix, uses);

    return uses;
  }

  async #open(folder: string): Promise<ComparedBuild> {
    const build = this.#builds.get(folder) ?? readComparedBuild(folder);

    this.#builds.set(folder, build);

    return build;
  }
}
