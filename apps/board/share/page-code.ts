import type { CodeMap, CodePart, StyleRule } from '@soba/bridge/code-map';

import type { NamedFunction } from './code-pieces.ts';

import { CodePieces } from './code-pieces.ts';

// The previews of Storybook are around every story.
const STORYBOOK_FOLDER = '.storybook/';

// What a page used while it loaded.
export interface PageUse {
  readonly classes: readonly string[];
  readonly functions: readonly string[];
  // The path from the folder of the build.
  readonly storyFile: string;
}

// One build of a Storybook, as its code map tells it.
export class BuiltCode {
  readonly #definitions: ReadonlyMap<string, readonly StyleRule[]>;
  readonly #functions: ReadonlyMap<string, NamedFunction>;
  readonly #map: CodeMap;
  readonly #names: ReadonlyMap<number, string>;
  readonly #parts: ReadonlyMap<string, ReadonlyMap<string, CodePart>>;
  // Every page needs them.
  readonly #sharedParts: readonly { readonly file: string; readonly part: CodePart }[];

  public constructor(map: CodeMap) {
    const functions = Object.entries(map.modules).flatMap(([file, { parts }]) =>
      parts.flatMap(({ functions: own, label }) =>
        own.map((tracked, place) => ({
          file,
          name: `${file}#${label}#${String(place)}`,
          tracked,
        })),
      ),
    );

    this.#definitions = Map.groupBy(map.rules, ({ defines }) => defines ?? '');
    this.#functions = new Map(functions.map(({ name, ...found }) => [name, found]));
    this.#map = map;
    this.#names = new Map(functions.map(({ name, tracked }) => [tracked.id, name]));

    this.#parts = new Map(
      Object.entries(map.modules).map(([file, { parts }]) => [
        file,
        new Map(parts.flatMap((part) => part.names.map((name) => [name, part] as const))),
      ]),
    );

    this.#sharedParts = Object.entries(map.modules).flatMap(([file, { parts }]) =>
      parts.flatMap((part) =>
        part.isEffect || file.startsWith(STORYBOOK_FOLDER) ? [{ file, part }] : [],
      ),
    );
  }

  // A page tells the number of each function that ran. A number belongs to one build, and a name to all of them.
  public listFunctionNames(ids: readonly number[]): readonly string[] {
    return ids.flatMap((id) => this.#names.get(id) ?? []);
  }

  // The hash of each piece of code that the page needs, by the name of the piece.
  public listPieces({ classes, functions, storyFile }: PageUse): ReadonlyMap<string, string> {
    const pieces = new CodePieces(this.#map, this.#parts);

    for (const { file, part } of this.#sharedParts) {
      pieces.addPart(file, part);
    }

    for (const part of this.#map.modules[storyFile]?.parts ?? []) {
      pieces.addPart(storyFile, part);
    }

    for (const name of functions) {
      pieces.addFunction(name, this.#functions.get(name));
    }

    return new Map([
      ...pieces.list(),
      ...this.#listStyles(new Set(classes)).map((hash) => [`style ${hash}`, hash] as const),
    ]);
  }

  // The rules whose classes are all on the page, and the variables and animations that they need.
  #listStyles(classes: ReadonlySet<string>): string[] {
    const rules = new Set(
      this.#definitions.get('')?.filter((rule) => rule.classes.every((name) => classes.has(name))),
    );

    // The set grows while the loop runs.
    for (const { uses } of rules) {
      for (const definition of uses.flatMap((name) => this.#definitions.get(name) ?? [])) {
        rules.add(definition);
      }
    }

    return [...rules].map(({ hash }) => hash);
  }
}

// Says if a change of the code can change the page. The page tells what it used in the build before.
export function canChange(use: PageUse, before: BuiltCode, now: BuiltCode): boolean {
  const pieces = before.listPieces(use);
  const newPieces = now.listPieces(use);

  return (
    pieces.size !== newPieces.size ||
    [...pieces].some(([name, hash]) => newPieces.get(name) !== hash)
  );
}
