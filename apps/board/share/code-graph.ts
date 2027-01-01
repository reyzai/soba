import type { CodeMap, CodePart } from '@soba/bridge/code-map';

import { EVERYTHING, ModuleExports } from './module-exports.ts';

// The previews of Storybook are around every story.
const STORYBOOK_FOLDER = '.storybook/';

// A piece of the code, or a name that leads to one.
interface CodeNode {
  // Two builds have the same piece when both have the same signature for it.
  signature: string;
  readonly uses: Set<string>;
}

// The code can use any word as a name, also one that every object has, such as `constructor`.
function findOwn<Value>(record: Readonly<Record<string, Value>>, name: string): Value | undefined {
  return Object.hasOwn(record, name) ? record[name] : undefined;
}

export function toPartKey(file: string, label: string): string {
  return `part ${file}#${label}`;
}

/*
 * The code of one build: which piece uses which other one. A function and the statement around it are two pieces,
 * because a page can need the one without a run of the other.
 */
export class CodeGraph {
  // The pieces that every page needs, such as a statement with an effect.
  public readonly everywhere = new Set<string>();
  // The statement around each function.
  public readonly owners = new Map<string, string>();
  // The statements that no other code names.
  readonly #effects = new Set<string>();
  readonly #exports: ModuleExports;
  readonly #map: CodeMap;
  readonly #nodes = new Map<string, CodeNode>();
  readonly #parts: ReadonlyMap<string, ReadonlyMap<string, CodePart>>;
  // The names that are still to follow.
  readonly #steps: (() => void)[] = [];
  readonly #storyFiles: ReadonlySet<string>;
  #users: ReadonlyMap<string, readonly string[]> | undefined;

  // `storyFiles` are the modules that a page loads only for its own story.
  public constructor(map: CodeMap, storyFiles: ReadonlySet<string>) {
    this.#storyFiles = storyFiles;
    this.#exports = new ModuleExports(map);
    this.#map = map;

    this.#parts = new Map(
      Object.entries(map.modules).map(([file, { parts }]) => [
        file,
        new Map(parts.flatMap((part) => part.names.map((name) => [name, part] as const))),
      ]),
    );

    this.#addNode('base', map.base);
    this.everywhere.add('base');

    for (const [file, { parts }] of Object.entries(map.modules)) {
      for (const part of parts) {
        this.#addPart(file, part);
      }
    }

    for (let step = this.#steps.pop(); step !== undefined; step = this.#steps.pop()) {
      step();
    }
  }

  // The pieces of both builds that differ, and the effects that only one of them has. Any other new piece counts
  // through the code that uses it, because that code changed too.
  public listChanged(before: CodeGraph): readonly string[] {
    const changed = [...this.#nodes].flatMap(([key, { signature }]) => {
      const earlier = before.#nodes.get(key);

      const isChanged =
        earlier === undefined ? this.#effects.has(key) : earlier.signature !== signature;

      return isChanged ? [key] : [];
    });

    return [...changed, ...[...before.#effects].filter((key) => !this.#nodes.has(key))];
  }

  // Each piece that needs one of these. With `isRunKnown`, a change inside of a function stays there, because the page
  // tells if the function ran.
  public listUsers(keys: readonly string[], isRunKnown: boolean): ReadonlySet<string> {
    this.#users ??= this.#readUsers();

    const users = this.#users;
    const found = new Set(keys);

    // The set grows while the loop runs.
    for (const key of found) {
      for (const user of users.get(key) ?? []) {
        found.add(user);
      }

      const owner = isRunKnown ? undefined : this.owners.get(key);

      if (owner !== undefined) {
        found.add(owner);
      }
    }

    return found;
  }

  #readUsers(): ReadonlyMap<string, readonly string[]> {
    const users = new Map<string, string[]>();

    for (const [key, { uses }] of this.#nodes) {
      for (const used of uses) {
        const others = users.get(used);

        if (others === undefined) {
          users.set(used, [key]);
        } else {
          others.push(key);
        }
      }
    }

    return users;
  }

  // Two statements without a name can be equal, and then they are one piece.
  #addNode(key: string, signature: string): CodeNode {
    const node = this.#nodes.get(key) ?? { signature, uses: new Set() };

    this.#nodes.set(key, node);

    return node;
  }

  #addPart(file: string, part: CodePart): void {
    const key = toPartKey(file, part.label);
    const node = this.#addNode(key, part.hash);

    if (part.isEffect) {
      this.#effects.add(key);
    }

    if ((part.isEffect && !this.#storyFiles.has(file)) || file.startsWith(STORYBOOK_FOLDER)) {
      this.everywhere.add(key);
    }

    this.#addNames(node, file, part);

    for (const tracked of part.functions) {
      const functionNode = this.#addNode(tracked.id, tracked.hash);

      this.owners.set(tracked.id, key);
      this.#addNames(functionNode, file, tracked);

      for (const loaded of tracked.loads) {
        functionNode.uses.add(this.#addExport(loaded, EVERYTHING));
      }
    }
  }

  // `members` holds the names that the code only reads members of.
  #addNames(
    node: CodeNode,
    file: string,
    { members, uses }: Pick<CodePart, 'members' | 'uses'>,
  ): void {
    for (const name of uses) {
      const own = this.#parts.get(file)?.get(name);
      const source = findOwn(this.#map.modules[file]?.imports ?? {}, name);

      if (own !== undefined) {
        node.uses.add(toPartKey(file, own.label));
      } else if (source !== undefined) {
        // The name leads somewhere else when its source differs.
        const key = `import ${file} ${name}`;

        this.#addNode(key, source.join(' '));
        node.uses.add(key);

        for (const member of findOwn(members, name) ?? [EVERYTHING]) {
          node.uses.add(this.#addExport(...source, member));
        }
      }
    }
  }

  // The member counts only when the name turns out to be a whole module. Answers the key of the name.
  #addExport(file: string, name: string, member = EVERYTHING): string {
    if (name === EVERYTHING && member !== EVERYTHING) {
      return this.#addExport(file, member);
    }

    const key = `export ${file} ${name} ${member}`;

    if (!this.#nodes.has(key)) {
      const node = this.#addNode(key, '');

      this.#steps.push(() => {
        this.#followExport(node, { file, member, name });
      });
    }

    return key;
  }

  #followExport(
    node: CodeNode,
    {
      file,
      member,
      name,
    }: { readonly file: string; readonly member: string; readonly name: string },
  ): void {
    const found = this.#map.modules[file];

    if (found === undefined) {
      node.signature = this.#map.files[file] ?? '';

      return;
    }

    const source = findOwn(found.exports, name);
    const all = name === EVERYTHING ? Object.values(found.exports) : [];
    const sources = source === undefined ? all : [source];
    const stars = source === undefined ? this.#exports.listStars(file, name) : [];

    // The name leads somewhere else when one of these differs.
    node.signature = [...sources.map((other) => other.join(' ')), ...stars].join('|');

    for (const [sourceFile, sourceName] of sources) {
      if (sourceFile === file) {
        this.#addNames(node, file, { members: {}, uses: [sourceName] });
      } else {
        node.uses.add(this.#addExport(sourceFile, sourceName, member));
      }
    }

    for (const star of stars) {
      node.uses.add(this.#addExport(star, name, member));
    }
  }
}
