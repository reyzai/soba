import type { ESTree } from 'vite';

import { MagicString } from 'magic-string';
import { z } from 'zod';

import type { CodePart } from './code-map.ts';

import { RUNS_VARIABLE } from './code-map.ts';
import { hashText } from './hash-text.ts';

const WORD = /[\w$]+/gu;

// A bundler reads it only when it stands right before its call.
const PURE = /\/\*\s*[#@]__PURE__\s*\*\/\s*$/u;
const LONGEST_PURE = 40;

const FUNCTION_TYPES = new Set([
  'ArrowFunctionExpression',
  'FunctionDeclaration',
  'FunctionExpression',
]);

const MODULE_NAME = z.object({ type: z.literal('Literal'), value: z.string() });

type FunctionNode = ESTree.ArrowFunctionExpression | ESTree.Function;

// A module and a name in it, as the code writes them.
type Source = readonly [module: string, name: string];

// `loads` are still as the code writes them, and `uses` holds each word of the text.
export interface ParsedModule {
  readonly code: string;
  readonly exports: ReadonlyMap<string, Source>;
  // Each name that this module exports under another one.
  readonly ownExports: ReadonlyMap<string, string>;
  readonly imports: ReadonlyMap<string, Source>;
  readonly map: string;
  readonly parts: readonly CodePart[];
  readonly stars: readonly string[];
}

interface ModuleOptions {
  readonly code: string;
  readonly takeId: () => number;
  readonly program: ESTree.Program;
}

function isFunction(node: ESTree.Node): node is FunctionNode {
  return FUNCTION_TYPES.has(node.type) && 'body' in node && node.body !== null;
}

function isNode(value: unknown): value is ESTree.Node {
  return value instanceof Object && 'type' in value && 'start' in value;
}

function listChildren(node: ESTree.Node): ESTree.Node[] {
  return Object.values<unknown>({ ...node, parent: null })
    .flat()
    .filter((value) => isNode(value));
}

// The functions that stand in no other function.
function listFunctions(node: ESTree.Node): FunctionNode[] {
  return isFunction(node) ? [node] : listChildren(node).flatMap((child) => listFunctions(child));
}

function listLoads(node: ESTree.Node): string[] {
  if (node.type !== 'ImportExpression') {
    return listChildren(node).flatMap((child) => listLoads(child));
  }

  const { data } = MODULE_NAME.safeParse(node.source);

  return data === undefined ? [] : [data.value];
}

function listWords(text: string): string[] {
  return [...new Set(text.match(WORD))];
}

function readName(node: ESTree.ModuleExportName): string {
  return node.type === 'Literal' ? node.value : node.name;
}

function listBoundNames(pattern: ESTree.BindingPattern | ESTree.BindingRestElement): string[] {
  switch (pattern.type) {
    case 'ArrayPattern': {
      return pattern.elements.flatMap((element) =>
        element === null ? [] : listBoundNames(element),
      );
    }

    case 'AssignmentPattern': {
      return listBoundNames(pattern.left);
    }

    case 'Identifier': {
      return [pattern.name];
    }

    case 'ObjectPattern': {
      return pattern.properties.flatMap((property) =>
        listBoundNames(property.type === 'Property' ? property.value : property),
      );
    }

    case 'RestElement': {
      return listBoundNames(pattern.argument);
    }

    default: {
      return [];
    }
  }
}

class ModuleReader {
  readonly #code: string;
  readonly #exports = new Map<string, Source>();
  readonly #imports = new Map<string, Source>();
  readonly #takeId: () => number;
  readonly #output: MagicString;
  readonly #ownExports = new Map<string, string>();
  readonly #parts: CodePart[] = [];
  readonly #stars: string[] = [];

  public constructor({ code, takeId }: ModuleOptions) {
    this.#code = code;
    this.#takeId = takeId;
    this.#output = new MagicString(code);
  }

  public read({ body }: ESTree.Program): ParsedModule {
    for (const statement of body) {
      this.#readStatement(statement);
    }

    return {
      code: this.#output.toString(),
      exports: this.#exports,
      imports: this.#imports,
      map: this.#output.generateMap({ hires: 'boundary' }).toString(),
      ownExports: this.#ownExports,
      parts: this.#parts,
      stars: this.#stars,
    };
  }

  #readStatement(statement: ESTree.Directive | ESTree.Statement): void {
    if (statement.type === 'ImportDeclaration') {
      this.#readImports(statement);
    } else if (statement.type === 'ExportAllDeclaration') {
      this.#readStar(statement);
    } else if (statement.type === 'ExportNamedDeclaration') {
      this.#readExports(statement);
    } else if (statement.type === 'ExportDefaultDeclaration') {
      this.#readDefault(statement);
    } else {
      this.#readDeclaration(statement);
    }
  }

  #readDefault({ declaration }: ESTree.ExportDefaultDeclaration): void {
    const name = ('id' in declaration ? declaration.id?.name : undefined) ?? 'default';

    this.#ownExports.set('default', name);
    this.#addPart(declaration, [name]);
  }

  #readStar({ exported, source }: ESTree.ExportAllDeclaration): void {
    if (exported === null) {
      this.#stars.push(source.value);
    } else {
      this.#exports.set(readName(exported), [source.value, '*']);
    }
  }

  #readExports({ declaration, source, specifiers }: ESTree.ExportNamedDeclaration): void {
    for (const { exported, local } of specifiers) {
      if (source === null) {
        this.#ownExports.set(readName(exported), readName(local));
      } else {
        this.#exports.set(readName(exported), [source.value, readName(local)]);
      }
    }

    if (declaration !== null) {
      for (const name of this.#readDeclaration(declaration)) {
        this.#ownExports.set(name, name);
      }
    }
  }

  #readImports({ source, specifiers }: ESTree.ImportDeclaration): void {
    for (const specifier of specifiers) {
      if (specifier.type === 'ImportSpecifier') {
        this.#imports.set(specifier.local.name, [source.value, readName(specifier.imported)]);
      } else {
        const name = specifier.type === 'ImportDefaultSpecifier' ? 'default' : '*';

        this.#imports.set(specifier.local.name, [source.value, name]);
      }
    }
  }

  // Answers the names that it adds to the module.
  #readDeclaration(statement: ESTree.Directive | ESTree.Statement): string[] {
    if (statement.type === 'VariableDeclaration') {
      return statement.declarations.flatMap((declaration) => {
        const names = listBoundNames(declaration.id);

        this.#addPart(declaration, names);

        return names;
      });
    }

    const name =
      'id' in statement && statement.id?.type === 'Identifier' ? [statement.id.name] : [];

    this.#addPart(statement, name);

    return name;
  }

  #addPart(node: ESTree.Node, names: readonly string[]): void {
    const functions = listFunctions(node);
    let rest = '';
    let end = node.start;

    for (const { end: functionEnd, start } of functions) {
      rest += `${this.#code.slice(end, start)}ƒ`;
      end = functionEnd;
    }

    rest += this.#code.slice(end, node.end);

    const hash = hashText(rest);

    this.#parts.push({
      functions: functions.map((part) => this.#trackFunction(part)),
      hash,
      isEffect: names.length === 0,
      label: names.length === 0 ? `effect ${hash}` : names.join(' '),
      names: [...names],
      uses: listWords(rest),
    });
  }

  // Lets the function tell that it ran.
  #trackFunction(node: FunctionNode): CodePart['functions'][number] {
    const { body, end, start } = node;
    const id = this.#takeId();
    const text = this.#code.slice(start, end);
    const call = `globalThis.${RUNS_VARIABLE}?.add(${id})`;

    if (body?.type === 'BlockStatement') {
      const directive = body.body.findLast(
        (statement) => 'directive' in statement && statement.directive !== null,
      );

      this.#output.appendRight(directive?.end ?? body.start + 1, `;${call};`);
    } else if (body !== null) {
      const before = this.#code.slice(Math.max(body.start - LONGEST_PURE, 0), body.start);
      const { length } = PURE.exec(before)?.[0] ?? '';

      this.#output.appendRight(body.start - length, `(${call},`).appendLeft(body.end, ')');
    }

    return { hash: hashText(text), id, loads: listLoads(node), uses: listWords(text) };
  }
}

// Splits a module into its statements and functions, and adds the call that tells which functions ran.
export function readCodeParts(options: ModuleOptions): ParsedModule {
  return new ModuleReader(options).read(options.program);
}
