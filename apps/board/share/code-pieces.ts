import type { CodeMap, CodePart } from '@soba/bridge/code-map';

const EVERYTHING = '*';

export interface NamedFunction {
  readonly file: string;
  readonly tracked: CodePart['functions'][number];
}

// Follows the names in the code from one module to the next.
export class CodePieces {
  readonly #map: CodeMap;
  readonly #parts: ReadonlyMap<string, ReadonlyMap<string, CodePart>>;
  readonly #pieces = new Map<string, string>();
  // The names that are still to follow. A set grows while a loop runs over it.
  readonly #steps = new Map<string, () => void>();

  public constructor(map: CodeMap, parts: ReadonlyMap<string, ReadonlyMap<string, CodePart>>) {
    this.#map = map;
    this.#parts = parts;
    this.#pieces.set('base', map.base);
  }

  public list(): ReadonlyMap<string, string> {
    for (const follow of this.#steps.values()) {
      follow();
    }

    return this.#pieces;
  }

  public addPart(file: string, { hash, label, uses }: CodePart): void {
    this.#pieces.set(`${file}#${label}`, hash);
    this.#addNames(file, uses);
  }

  // A function that this build does not have is a change too.
  public addFunction(name: string, found: NamedFunction | undefined): void {
    this.#pieces.set(name, found?.tracked.hash ?? '');

    if (found !== undefined) {
      this.#addNames(found.file, found.tracked.uses);

      for (const file of found.tracked.loads) {
        this.#addExport(file, EVERYTHING);
      }
    }
  }

  #addNames(file: string, names: readonly string[]): void {
    for (const name of names) {
      this.#addStep(`${file}#${name}`, () => {
        this.#followName(file, name);
      });
    }
  }

  #addExport(file: string, name: string): void {
    this.#addStep(`${file}>${name}`, () => {
      this.#followExport(file, name);
    });
  }

  #addStep(key: string, follow: () => void): void {
    if (!this.#steps.has(key)) {
      this.#steps.set(key, follow);
    }
  }

  #followName(file: string, name: string): void {
    const part = this.#parts.get(file)?.get(name);
    const source = this.#map.modules[file]?.imports[name];

    if (part !== undefined) {
      this.addPart(file, part);
    } else if (source !== undefined) {
      this.#addExport(...source);
    }
  }

  #followExport(file: string, name: string): void {
    const found = this.#map.modules[file];

    if (found === undefined) {
      this.#pieces.set(file, this.#map.files[file] ?? '');

      return;
    }

    const { exports: names, stars } = found;
    const source = names[name];
    const sources = name === EVERYTHING ? Object.values(names) : [];

    for (const [sourceFile, sourceName] of source === undefined ? sources : [source]) {
      if (sourceFile === file) {
        this.#addNames(file, [sourceName]);
      } else {
        this.#addExport(sourceFile, sourceName);
      }
    }

    if (source === undefined) {
      for (const star of stars) {
        this.#addExport(star, name);
      }
    }
  }
}
