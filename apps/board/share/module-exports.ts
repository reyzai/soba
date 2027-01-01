import type { CodeMap } from '@soba/bridge/code-map';

export const EVERYTHING = '*';

interface Stars {
  readonly byName: ReadonlyMap<string, readonly string[]>;
  // Nobody knows the names of these without a look at other modules.
  readonly unknown: readonly string[];
}

// Finds the modules that stand behind the `export *` of a module. A product can have thousands of them in one file, such
// as one for each text, so each file is read once.
export class ModuleExports {
  readonly #map: CodeMap;
  readonly #stars = new Map<string, Stars>();

  public constructor(map: CodeMap) {
    this.#map = map;
  }

  // The modules that can export the name.
  public listStars(file: string, name: string): readonly string[] {
    if (name === EVERYTHING) {
      return this.#map.modules[file]?.stars ?? [];
    }

    const stars = this.#stars.get(file) ?? this.#readStars(file);

    this.#stars.set(file, stars);

    return [...(stars.byName.get(name) ?? []), ...stars.unknown];
  }

  #readStars(file: string): Stars {
    const byName = new Map<string, string[]>();
    const unknown: string[] = [];

    for (const star of this.#map.modules[file]?.stars ?? []) {
      const found = this.#map.modules[star];

      for (const name of Object.keys(found?.exports ?? {})) {
        byName.set(name, [...(byName.get(name) ?? []), star]);
      }

      if (found === undefined || found.stars.length > 0) {
        unknown.push(star);
      }
    }

    return { byName, unknown };
  }
}
