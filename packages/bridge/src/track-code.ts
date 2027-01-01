import type { Plugin, ResolvedConfig, Rolldown } from 'vite';

import path from 'node:path';

import type { CodeMap, CodeModule, CodePart } from './code-map.ts';
import type { ParsedModule } from './read-code-parts.ts';

import { CODE_MAP_FILE } from './code-map.ts';
import { hashText } from './hash-text.ts';
import { readCodeParts } from './read-code-parts.ts';
import { readStyleRules } from './read-style-rules.ts';

const SCRIPT = /\.[cm]?[jt]sx?$/u;
const TRACKED = /\.[cm]?[jt]sx?(?:\?|$)/u;

// Vite makes a module of the content or of the address of such a file.
const FILE_QUERY = /[?&](?:inline|raw|url|worker|sharedworker)\b/u;

// The sheet itself is not in such a module, only its address. The map has the rules of each sheet.
const STYLE_ADDRESS = /\.css\?(?:.*&)?url\b/u;
const INLINE_FILE = 'data:';

// The way from the project to a package outside of it, such as one in the cache of a package manager. It is another one
// from each checkout.
const WAY_OUT = /(?:(?:\.\.\/)+|(?<=['"`])\/)[^'"`\s]*?node_modules\//gu;

// This addon. It is not the product, and it stands outside of a checkout that Soba builds.
const OWN_FOLDER = `${import.meta.dirname}${path.sep}`;

// The name of a folder of pnpm ends with the versions of the packages around its package. So the update of one package
// renames the folders of others that stay the same.
const PACKAGES_AROUND = /(?<folder>\/\.pnpm\/[^/]*?@\d[^/_]*)_[^/]*/gu;

// Storybook makes a module that imports each addon. It names an import after the whole path of its file, as a number.
const MADE_MODULE = /^\0?virtual:/u;
const PATH_NUMBER = /(?<=\w_)\d+\b/gu;

// It lists each story, so a new story would change every state.
const STORY_LIST = 'storybook-stories.js';

// The same package has the same name in each checkout and after each install.
function shortenPackagePaths(text: string): string {
  return text.replaceAll(WAY_OUT, '../node_modules/').replaceAll(PACKAGES_AROUND, '$<folder>');
}

function toModulePath(id: string, root: string): string {
  return id.startsWith(OWN_FOLDER)
    ? `soba/${path.relative(OWN_FOLDER, id)}`
    : shortenPackagePaths(path.relative(root, id));
}

// The words that can be a class, such as the ones of a text with several classes.
function listClassWords(code: string): ReadonlySet<string> {
  return new Set(code.split(/[\s'"`]+/u));
}

function isOfProject(id: string): boolean {
  return !id.startsWith('\0') && !MADE_MODULE.test(id) && !id.includes('/node_modules/');
}

function isTracked(id: string): boolean {
  const [file = ''] = id.split('?', 1);

  return (
    !id.startsWith(OWN_FOLDER) &&
    isOfProject(id) &&
    path.isAbsolute(id) &&
    SCRIPT.test(file) &&
    !FILE_QUERY.test(id)
  );
}

interface WriterOptions {
  readonly context: Rolldown.PluginContext;
  readonly parsed: ReadonlyMap<string, ParsedModule>;
  // The folder of the app.
  readonly root: string;
  readonly words: ReadonlyMap<string, ReadonlySet<string>>;
}

class CodeMapWriter {
  readonly #context: Rolldown.PluginContext;
  // The modules behind each file. Two folders of pnpm can hold the same version of a package, and both count.
  readonly #files = new Map<string, Set<string>>();
  readonly #hashes = new Map<string, string>();
  readonly #parsed: ReadonlyMap<string, ParsedModule>;
  // By the folder of the importer and the name that it writes.
  readonly #paths = new Map<string, Promise<string>>();
  // The modules outside the project that a module of it reaches.
  readonly #reached = new Set<string>();
  readonly #root: string;
  readonly #words: WriterOptions['words'];

  public constructor({ context, parsed, root, words }: WriterOptions) {
    this.#context = context;
    this.#parsed = parsed;
    this.#root = root;
    this.#words = words;
  }

  public async write(styles: readonly string[]): Promise<CodeMap> {
    const ids = [...this.#context.getModuleIds()];
    const rules = await Promise.all(styles.map(async (css) => readStyleRules(css)));
    const classes = new Set(rules.flat().flatMap((rule) => rule.classes));

    const modules = await Promise.all(
      ids.flatMap((id) => {
        const parsed = this.#parsed.get(id);

        return parsed === undefined ? [] : [this.#toModule(id, parsed, classes)];
      }),
    );

    const base = ids.filter(
      (id) => !this.#parsed.has(id) && !this.#reached.has(id) && !id.includes(STORY_LIST),
    );

    return {
      base: this.#hashModules(base),
      files: Object.fromEntries(
        [...this.#files].map(([file, reached]) => [file, this.#hashModules([...reached])]),
      ),
      modules: Object.fromEntries(modules),
      rules: rules.flat(),
    };
  }

  async #toModule(
    id: string,
    parsed: ParsedModule,
    classes: ReadonlySet<string>,
  ): Promise<readonly [string, CodeModule]> {
    const { exports: otherExports, imports, ownExports, parts, stars } = parsed;

    const written = [
      ...[...imports.values(), ...otherExports.values()].map(([module]) => module),
      ...parts.flatMap(({ functions }) => functions.flatMap(({ loads }) => loads)),
      ...stars,
    ];

    const paths = new Map(
      await Promise.all(
        [...new Set(written)].map(
          async (module) => [module, await this.#findPath(module, id)] as const,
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

    function pickMembers(members: CodePart['members']): CodePart['members'] {
      return Object.fromEntries(Object.entries(members).filter(([name]) => imports.has(name)));
    }

    const known = new Set([...imports.keys(), ...parts.flatMap(({ names }) => names)]);
    const own = this.#toPath(id);

    return [
      own,
      {
        classes: [...(this.#words.get(id) ?? [])].filter((word) => classes.has(word)),
        exports: Object.fromEntries([
          ...toReferences(otherExports),
          ...[...ownExports].map(([name, local]): [string, [string, string]] => [
            name,
            [own, local],
          ]),
        ]),
        imports: Object.fromEntries(toReferences(imports)),
        parts: parts.map(({ functions, hash, isEffect, label, members, names, uses }) => ({
          functions: functions.map((tracked) => ({
            hash: tracked.hash,
            id: tracked.id,
            loads: listPaths(tracked.loads),
            members: pickMembers(tracked.members),
            uses: tracked.uses.filter((word) => known.has(word)),
          })),
          hash,
          isEffect,
          label,
          members: pickMembers(members),
          names,
          uses: uses.filter((word) => known.has(word)),
        })),
        stars: listPaths(stars),
      },
    ];
  }

  #toPath(id: string): string {
    return toModulePath(id, this.#root);
  }

  // Each file of a folder finds the same module under a name.
  async #findPath(module: string, importer: string): Promise<string> {
    const key = `${path.dirname(importer)} ${module}`;
    const found = this.#paths.get(key) ?? this.#resolve(module, importer);

    this.#paths.set(key, found);

    return found;
  }

  async #resolve(module: string, importer: string): Promise<string> {
    const resolved = await this.#context.resolve(module, importer);

    if (resolved === null) {
      return module;
    }

    const file = this.#toPath(resolved.id);

    const known = this.#files.get(file) ?? new Set();

    if (!this.#parsed.has(resolved.id) && !known.has(resolved.id)) {
      const ids = this.#listReached(resolved.id);

      for (const id of ids) {
        this.#reached.add(id);
        known.add(id);
      }

      this.#files.set(file, known);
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
    const text = shortenPackagePaths(
      (code ?? id).replaceAll(this.#root, '').replaceAll(OWN_FOLDER, ''),
    );

    const named = MADE_MODULE.test(id) ? text.replaceAll(PATH_NUMBER, '') : text;
    const isAddress = STYLE_ADDRESS.test(id) && !text.includes(INLINE_FILE);
    const hash = hashText(isAddress || id.startsWith(OWN_FOLDER) ? '' : named);

    this.#hashes.set(id, hash);

    return hash;
  }
}

/*
 * Writes what the code of the build consists of, and lets each function tell that it ran. So Soba finds the
 * states that a change can touch, and opens no browser for it.
 */
export function trackCode(): Plugin {
  const parsed = new Map<string, ParsedModule>();
  const words = new Map<string, ReadonlySet<string>>();
  let needsMap = false;
  let root = '';

  function readConfig(config: ResolvedConfig): void {
    ({ root } = config);
    needsMap = config.build.sourcemap !== false;
  }

  function trackModule(
    this: Rolldown.TransformPluginContext,
    code: string,
    id: string,
  ): { code: string; map: string | null } | null {
    if (!isTracked(id)) {
      return null;
    }

    const modulePath = toModulePath(id, root);

    const module = readCodeParts({
      code,
      id,
      needsMap,
      path: modulePath,
      program: this.parse(code),
    });

    parsed.set(id, module);
    words.set(id, listClassWords(code));

    return { code: module.code, map: module.map };
  }

  return {
    apply: 'build',
    configResolved: readConfig,
    enforce: 'post',
    async generateBundle(_options, bundle): Promise<void> {
      const styles = Object.values(bundle).flatMap((file) =>
        file.type === 'asset' && file.fileName.endsWith('.css') ? [file.source.toString()] : [],
      );

      const map = await new CodeMapWriter({ context: this, parsed, root, words }).write(styles);

      this.emitFile({ fileName: CODE_MAP_FILE, source: JSON.stringify(map), type: 'asset' });
    },
    name: 'soba-track-code',
    // Without the filter, the bundler copies each package into JavaScript and back.
    transform: {
      filter: { id: { exclude: /\/node_modules\//u, include: TRACKED } },
      handler: trackModule,
    },
  };
}
