import type { ESTree } from 'vite';

import { z } from 'zod';

const MODULE_NAME = z.object({ type: z.literal('Literal'), value: z.string() });

export type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function;

// What one piece of code reads.
export interface Syntax {
  // The functions that stand in no other function. Only a reader that stops at them fills it.
  readonly functions: readonly FunctionNode[];
  // The modules that the code loads later.
  readonly loads: readonly string[];
  // The members that it reads, by the name of their object. A name that also stands alone can give all of its members
  // away, so it is not in the answer.
  readonly members: Record<string, string[]>;
}

function isNode(value: unknown): value is ESTree.Node {
  return value instanceof Object && 'type' in value && 'start' in value;
}

function isFunction(node: ESTree.Node): node is FunctionNode {
  return (
    (node.type === 'ArrowFunctionExpression' ||
      node.type === 'FunctionDeclaration' ||
      node.type === 'FunctionExpression') &&
    node.body !== null
  );
}

// Goes through the tree once, because a big product has thousands of modules in each build.
class SyntaxReader {
  readonly #alone = new Set<string>();
  readonly #functions: FunctionNode[] = [];
  readonly #loads: string[] = [];
  readonly #members = new Map<string, Set<string>>();
  readonly #stopsAtFunctions: boolean;

  public constructor(stopsAtFunctions: boolean) {
    this.#stopsAtFunctions = stopsAtFunctions;
  }

  public read(node: ESTree.Node): Syntax {
    this.#readNode(node);

    return {
      functions: this.#functions,
      loads: this.#loads,
      members: Object.fromEntries(
        [...this.#members].flatMap(([name, members]) =>
          this.#alone.has(name) ? [] : [[name, [...members]] as const],
        ),
      ),
    };
  }

  #readNode(node: ESTree.Node): void {
    if (this.#stopsAtFunctions && isFunction(node)) {
      this.#functions.push(node);

      return;
    }

    // The object of `m.buy`, when the code names the member.
    if (
      node.type === 'MemberExpression' &&
      !node.computed &&
      node.object.type === 'Identifier' &&
      node.property.type === 'Identifier'
    ) {
      this.#addMember(node.object.name, node.property.name);

      return;
    }

    if (node.type === 'Identifier') {
      this.#alone.add(node.name);
    } else if (node.type === 'ImportExpression') {
      const { data } = MODULE_NAME.safeParse(node.source);

      if (data !== undefined) {
        this.#loads.push(data.value);
      }
    }

    this.#readChildren(node);
  }

  #addMember(name: string, member: string): void {
    const members = this.#members.get(name);

    if (members === undefined) {
      this.#members.set(name, new Set([member]));
    } else {
      members.add(member);
    }
  }

  #readChildren(node: ESTree.Node): void {
    for (const value of Object.values<unknown>({ ...node, parent: null })) {
      if (isNode(value)) {
        this.#readNode(value);
      } else if (Array.isArray(value)) {
        for (const item of value.flat().filter((child) => isNode(child))) {
          this.#readNode(item);
        }
      }
    }
  }
}

export function readSyntax(
  node: ESTree.Node,
  { stopsAtFunctions }: { readonly stopsAtFunctions: boolean },
): Syntax {
  return new SyntaxReader(stopsAtFunctions).read(node);
}
