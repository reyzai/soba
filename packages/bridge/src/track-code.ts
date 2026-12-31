import type { Plugin, ResolvedConfig, Rolldown } from 'vite';

import path from 'node:path';

import type { CodeMap, CodeModule } from './code-map.ts';
import type { ParsedModule } from './read-code-parts.ts';

import { CODE_MAP_FILE } from './code-map.ts';
import { hashText } from './hash-text.ts';
import { readCodeParts } from './read-code-parts.ts';
import { readStyleRules } from './read-style-rules.ts';

const SCRIPT = /\.[cm]?[jt]sx?$/u;

// Vite makes a module of the content or of the address of such a file.
const FILE_QUERY = /[?&](?:inline|raw|url|worker|sharedworker)\b/u;

// It lists each story, so a new story would change every state.
const STORY_LIST = 'storybook-stories.js';

function isOfProject(id: string): boolean {
  return !id.startsWith('\0') && !id.startsWith('virtual:') && !id.includes('/node_modules/');
}

function isTracked(id: string): boolean {
  const [file = ''] = id.split('?', 1);

  return isOfProject(id) && path.isAbsolute(id) && SCRIPT.test(file) && !FILE_QUERY.test(id);
}

interface WriterOptions {
  readonly context: Rolldown.PluginContext;
  readonly parsed: ReadonlyMap<string, ParsedModule>;
  // The folder of the app.
  readonly root: string;
}

class CodeMapWriter {
  readonly #context: Rolldown.PluginContext;
  readonly #files = new Map<string, string>();
  readonly #hashes = new Map<string, string>();
  readonly #parsed: ReadonlyMap<string, ParsedModule>;
  // The modules outside the project that a module of it reaches.
  readonly #reached = new Set<string>();
  readonly #root: string;

  public constructor({ context, parsed, root }: WriterOptions) {
    this.#context = context;
    this.#parsed = parsed;
    this.#root = root;
  }

  public async write(styles: readonly string[]): Promise<CodeMap> {
    const ids = [...this.#context.getModuleIds()];

    const modules = await Promise.all(
      ids.flatMap((id) => {
        const parsed = this.#parsed.get(id);

        return parsed === undefined ? [] : [this.#toModule(id, parsed)];
      }),
    );

    const base = ids.filter(
      (id) => !this.#parsed.has(id) && !this.#reached.has(id) && !id.includes(STORY_LIST),
    );

    const rules = await Promise.all(styles.map(async (css) => readStyleRules(css)));

    return {
      base: this.#hashModules(base),
      files: Object.fromEntries(this.#files),
      modules: Object.fromEntries(modules),
      rules: rules.flat(),
    };
  }

  async #toModule(id: string, parsed: ParsedModule): Promise<readonly [string, CodeModule]> {
    const { exports: otherExports, imports, ownExports, parts, stars } = parsed;

    const written = [
      ...[...imports.values(), ...otherExports.values()].map(([module]) => module),
      ...parts.flatMap(({ functions }) => functions.flatMap(({ loads }) => loads)),
      ...stars,
    ];

    const paths = new Map(
      await Promise.all(
        [...new Set(written)].map(
          async (module) => [module, await this.#resolve(module, id)] as const,
        ),
      ),
    );

    function listPaths(names: readonly string[]): string[] {
      return names.map((name) => paths.get(name) ?? name);
    }

    function toReferences(sources: ParsedModule['imports']): [string, [string, string]][] {
      return [...sources].map(([local, [module, name]]) => [
        local,
        [paths.get(module) ?? module, name],
      ]);
    }

    const known = new Set([...imports.keys(), ...parts.flatMap(({ names }) => names)]);
    const own = this.#toPath(id);

    return [
      own,
      {
        exports: Object.fromEntries([
          ...toReferences(otherExports),
          ...[...ownExports].map(([name, local]): [string, [string, string]] => [
            name,
            [own, local],
          ]),
        ]),
        imports: Object.fromEntries(toReferences(imports)),
        parts: parts.map(({ functions, hash, isEffect, label, names, uses }) => ({
          functions: functions.map((tracked) => ({
            hash: tracked.hash,
            id: tracked.id,
            loads: listPaths(tracked.loads),
            uses: tracked.uses.filter((word) => known.has(word)),
          })),
          hash,
          isEffect,
          label,
          names,
          uses: uses.filter((word) => known.has(word)),
        })),
        stars: listPaths(stars),
      },
    ];
  }

  #toPath(id: string): string {
    return path.relative(this.#root, id);
  }

  async #resolve(module: string, importer: string): Promise<string> {
    const resolved = await this.#context.resolve(module, importer);

    if (resolved === null) {
      return module;
    }

    const file = this.#toPath(resolved.id);

    if (!this.#parsed.has(resolved.id) && !this.#files.has(file)) {
      const ids = this.#listReached(resolved.id);

      for (const id of ids) {
        this.#reached.add(id);
      }

      this.#files.set(file, this.#hashModules(ids));
    }

    return file;
  }

  // The module and each one that it imports, up to the code of the project.
  #listReached(first: string): string[] {
    const reached = new Set([first]);

    for (const id of reached) {
      const { dynamicallyImportedIds = [], importedIds = [] } =
        this.#context.getModuleInfo(id) ?? {};

      for (const other of [...importedIds, ...dynamicallyImportedIds]) {
        if (!this.#parsed.has(other)) {
          reached.add(other);
        }
      }
    }

    return [...reached];
  }

  #hashModules(ids: readonly string[]): string {
    return hashText(
      ids
        .map((id) => this.#hashModule(id))
        .toSorted()
        .join(' '),
    );
  }

  #hashModule(id: string): string {
    const known = this.#hashes.get(id);

    if (known !== undefined) {
      return known;
    }

    const { code } = this.#context.getModuleInfo(id) ?? {};
    // Two worktrees of one repository have the same code in two folders.
    const hash = hashText((code ?? id).replaceAll(this.#root, ''));

    this.#hashes.set(id, hash);

    return hash;
  }
}

/*
 * Writes what the code of the build consists of, and lets each function tell that it ran. So Soba finds the
 * states that a change can touch, and draws only those again.
 */
export function trackCode(): Plugin {
  const parsed = new Map<string, ParsedModule>();
  let functionCount = 0;
  let root = '';

  function takeId(): number {
    functionCount += 1;

    return functionCount;
  }

  function readRoot(config: ResolvedConfig): void {
    ({ root } = config);
  }

  function trackModule(
    this: Rolldown.TransformPluginContext,
    code: string,
    id: string,
  ): { code: string; map: string } | null {
    if (!isTracked(id)) {
      return null;
    }

    const module = readCodeParts({ code, program: this.parse(code), takeId });

    parsed.set(id, module);

    return { code: module.code, map: module.map };
  }

  return {
    apply: 'build',
    configResolved: readRoot,
    enforce: 'post',
    async generateBundle(_options, bundle): Promise<void> {
      const styles = Object.values(bundle).flatMap((file) =>
        file.type === 'asset' && file.fileName.endsWith('.css') ? [file.source.toString()] : [],
      );

      const map = await new CodeMapWriter({ context: this, parsed, root }).write(styles);

      this.emitFile({ fileName: CODE_MAP_FILE, source: JSON.stringify(map), type: 'asset' });
    },
    name: 'soba-track-code',
    transform: trackModule,
  };
}
