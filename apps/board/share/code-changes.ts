import type { StyleRule } from '@soba/bridge/code-map';

import type { ComparedBuild } from './compare/compared-build.ts';

import { toPartKey } from './code-graph.ts';

// A change that reaches more of the pages than this says nothing about one of them. A small product has no such change,
// because a person can look at all of its pages.
const SHARED_PART = 0.9;
const FEWEST_PAGES = 20;

const NO_WORD = /[^\p{L}\p{N}]/gu;

// What a page used while it showed.
export interface PageUse {
  readonly classes: ReadonlySet<string>;
  readonly functions: ReadonlySet<string>;
}

export interface CodeChanges {
  // The states whose own code changed.
  readonly changedIds: ReadonlySet<string>;
  // Whether code changed that nearly every page needs.
  readonly isSharedChanged: boolean;
  // The states that nobody saw yet, and that only import the changed code. Nobody knows if they run it.
  readonly uncheckedIds: ReadonlySet<string>;
}

interface Builds {
  readonly before: ComparedBuild;
  readonly now: ComparedBuild;
}

type Code = NonNullable<ComparedBuild['code']>;

function toPlainName(name: string): string {
  return name.replaceAll(NO_WORD, '').toLowerCase();
}

// The rules that only one of the builds has, and the ones that need a variable or an animation which differs.
function listChangedRules(before: readonly StyleRule[], now: readonly StyleRule[]): StyleRule[] {
  const hashes = new Set(before.map(({ hash }) => hash));
  const newHashes = new Set(now.map(({ hash }) => hash));

  const changed = new Set([
    ...now.filter(({ hash }) => !hashes.has(hash)),
    ...before.filter(({ hash }) => !newHashes.has(hash)),
  ]);

  const byUse = new Map<string, StyleRule[]>();

  for (const rule of now) {
    for (const name of rule.uses) {
      const users = byUse.get(name) ?? [];

      users.push(rule);
      byUse.set(name, users);
    }
  }

  // The set grows while the loop runs.
  for (const { defines } of changed) {
    for (const user of defines === null ? [] : (byUse.get(defines) ?? [])) {
      changed.add(user);
    }
  }

  return [...changed].filter(({ defines }) => defines === null);
}

// The pages that one change reaches.
interface Reach {
  // Every page needs the changed code.
  readonly isEverywhere: boolean;
  // The ones that somebody saw, so they ran the code.
  readonly seen: ReadonlySet<string>;
  // The others. They import the code.
  readonly unseen: ReadonlySet<string>;
}

const EVERYWHERE: Reach = { isEverywhere: true, seen: new Set(), unseen: new Set() };

function addPage(index: Map<string, string[]>, key: string, id: string): void {
  const pages = index.get(key);

  if (pages === undefined) {
    index.set(key, [id]);
  } else {
    pages.push(id);
  }
}

function listPages(
  index: ReadonlyMap<string, readonly string[]>,
  keys: ReadonlySet<string>,
): ReadonlySet<string> {
  return new Set([...keys].flatMap((key) => index.get(key) ?? []));
}

function findShared(sets: readonly ReadonlySet<string>[]): ReadonlySet<string> {
  const [first = new Set<string>(), ...others] = sets;

  return others.reduce((shared, other) => shared.intersection(other), first);
}

// Tells which pages a change of the code can touch. It goes from each change to its pages, so its work grows with the
// change and not with the number of the pages.
class ChangeSearch {
  readonly #code: Code;
  // The pages that somebody saw, by each class that they had.
  readonly #classes = new Map<string, string[]>();
  // The pages that somebody saw, by each piece that they used.
  readonly #seen = new Map<string, string[]>();
  // The pages that nobody saw yet, by each piece of their story file.
  readonly #unseen = new Map<string, string[]>();

  public constructor(
    code: Code,
    storyFiles: ReadonlyMap<string, readonly string[]>,
    uses: ReadonlyMap<string, PageUse>,
  ) {
    this.#code = code;

    for (const [file, ids] of storyFiles) {
      this.#addFile(file, ids, uses);
    }
  }

  // The pages that need the piece.
  public findPages(key: string): Reach {
    const { graph } = this.#code;
    const reached = graph.listUsers([key], true);

    if (!reached.isDisjointFrom(graph.everywhere)) {
      return EVERYWHERE;
    }

    return {
      isEverywhere: false,
      seen: listPages(this.#seen, reached),
      unseen: this.#findUnseen([key]),
    };
  }

  // The pages that have all classes of the rule.
  public findStyledPages({ classes }: StyleRule): Reach {
    if (classes.length === 0) {
      return EVERYWHERE;
    }

    const seen = classes.map((name) => new Set(this.#classes.get(name)));

    const unseen = classes.map((name) => this.#findUnseen(this.#code.classParts.get(name) ?? []));

    return { isEverywhere: false, seen: findShared(seen), unseen: findShared(unseen) };
  }

  #findUnseen(keys: readonly string[]): ReadonlySet<string> {
    return this.#unseen.size === 0
      ? new Set()
      : listPages(this.#unseen, this.#code.graph.listUsers(keys, false));
  }

  #addFile(file: string, ids: readonly string[], uses: ReadonlyMap<string, PageUse>): void {
    const names = new Map(ids.map((id) => [toPlainName(id.slice(id.indexOf('--') + 1)), id]));

    for (const { label } of this.#code.map.modules[file]?.parts ?? []) {
      // The statement of one story says nothing about the others of its file.
      const own = names.get(toPlainName(label));

      for (const id of own === undefined ? ids : [own]) {
        addPage(uses.has(id) ? this.#seen : this.#unseen, toPartKey(file, label), id);
      }
    }

    for (const id of ids) {
      const { classes = [], functions = [] } = uses.get(id) ?? {};

      for (const key of functions) {
        addPage(this.#seen, key, id);
      }

      for (const name of classes) {
        addPage(this.#classes, name, id);
      }
    }
  }
}

// Nobody knows the code of a build without Vite.
function toUnknownChanges(ids: readonly string[], isSame: boolean): CodeChanges {
  return {
    changedIds: new Set(),
    isSharedChanged: !isSame,
    uncheckedIds: new Set(isSame ? [] : ids),
  };
}

// Puts the pages of every change together. `seenCount` of the pages have a use.
function joinReaches(
  reaches: readonly Reach[],
  movedIds: readonly string[],
  { count, seenCount }: { readonly count: number; readonly seenCount: number },
): CodeChanges {
  const isSmall = count < FEWEST_PAGES;

  function isShared({ isEverywhere, seen }: Reach): boolean {
    return isEverywhere || (seenCount >= FEWEST_PAGES && seen.size > seenCount * SHARED_PART);
  }

  // Too many pages import the code to say that each of them runs it.
  function isVague({ unseen }: Reach): boolean {
    return !isSmall && unseen.size > (count - seenCount) * SHARED_PART;
  }

  const own = reaches.filter((reach) => !isShared(reach));

  const changedIds = new Set([
    ...movedIds,
    ...own.flatMap((reach) => [...reach.seen, ...(isVague(reach) ? [] : reach.unseen)]),
  ]);

  const vagueIds = new Set(own.flatMap((reach) => (isVague(reach) ? [...reach.unseen] : [])));

  return {
    changedIds,
    isSharedChanged: own.length < reaches.length,
    uncheckedIds: vagueIds.difference(changedIds),
  };
}

// Compares the states that both builds have. `uses` has the pages that somebody saw.
export function findCodeChanges(
  { before, now }: Builds,
  uses: ReadonlyMap<string, PageUse>,
): CodeChanges {
  const ids = [...now.storyFiles.keys()].filter((id) => before.storyFiles.has(id));

  if (before.code === null || now.code === null) {
    return toUnknownChanges(ids, before.name === now.name);
  }

  const storyFiles = Map.groupBy(ids, (id) => now.storyFiles.get(id) ?? '');
  const search = new ChangeSearch(now.code, storyFiles, uses);

  const reaches = [
    ...now.code.graph.listChanged(before.code.graph).map((key) => search.findPages(key)),
    ...listChangedRules(before.code.map.rules, now.code.map.rules).map((rule) =>
      search.findStyledPages(rule),
    ),
  ];

  // Nobody has to look at many pages to check a small product.
  if (ids.length < FEWEST_PAGES && reaches.some(({ isEverywhere }) => isEverywhere)) {
    return { changedIds: new Set(ids), isSharedChanged: true, uncheckedIds: new Set() };
  }

  return joinReaches(
    reaches,
    ids.filter((id) => before.storyFiles.get(id) !== now.storyFiles.get(id)),
    { count: ids.length, seenCount: ids.filter((id) => uses.has(id)).length },
  );
}
