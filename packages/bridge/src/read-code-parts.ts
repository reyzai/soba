import type { ESTree } from 'vite';

import { MagicString } from 'magic-string';

import type { CodePart } from './code-map.ts';
import type { FunctionNode } from './read-syntax.ts';

import { RUNS_VARIABLE } from './code-map.ts';
import { hashText, toShortId } from './hash-text.ts';
import { readSyntax } from './read-syntax.ts';

const WORD = /[\w$]+/gu;

// A bundler reads it only when it stands right before its call.
const PURE = /\/\*\s*[#@]__PURE__\s*\*\/\s*$/u;
const LONGEST_PURE = 40;

// A module and a name in it, as the code writes them.
type Source = readonly [module: string, name: string];

// `loads` are still as the code writes them, and `uses` holds each word of the text.
export interface ParsedModule {
  readonly code: string;
  readonly exports: ReadonlyMap<string, Source>;
  // Each name that this module exports under another one.
  readonly ownExports: ReadonlyMap<string, string>;
  readonly imports: ReadonlyMap<string, Source>;
  // Null for a build that writes no source maps.
  readonly map: string | null;
  readonly parts: readonly CodePart[];
  readonly stars: readonly string[];
}

interface ModuleOptions {
  readonly code: string;
  // The absolute path of the module. The code can hold it, and two checkouts of one repository have two of them.
  readonly id: string;
  readonly needsMap: boolean;
  // The same path in each checkout.
  readonly path: string;
  readonly program: ESTree.Program;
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
  readonly #id: string;
  readonly #imports = new Map<string, Source>();
  readonly #needsMap: boolean;
  readonly #output: MagicString;
  readonly #ownExports = new Map<string, string>();
  readonly #parts: CodePart[] = [];
  readonly #path: string;
  readonly #stars: string[] = [];

  public constructor({ code, id, needsMap, path }: ModuleOptions) {
    this.#code = code;
    this.#id = id;
    this.#needsMap = needsMap;
    this.#path = path;
    this.#output = new MagicString(code);
  }

  public read({ body }: ESTree.Program): ParsedModule {
    for (const statement of body) {
      // Storybook leaves a semicolon in each story file. As an effect, it would count for every page.
      if (statement.type !== 'EmptyStatement') {
        this.#readStatement(statement);
      }
    }

    return {
      code: this.#output.toString(),
      exports: this.#exports,
      imports: this.#imports,
      map: this.#needsMap ? this.#output.generateMap({ hires: 'boundary' }).toString() : null,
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
    const { functions, members } = readSyntax(node, { stopsAtFunctions: true });
    let rest = '';
    let end = node.start;

    for (const { end: functionEnd, start } of functions) {
      rest += `${this.#code.slice(end, start)}ƒ`;
      end = functionEnd;
    }

    rest += this.#code.slice(end, node.end);

    const hash = this.#hashCode(rest);

    const label = names.length === 0 ? `effect ${hash}` : names.join(' ');

    this.#parts.push({
      functions: functions.map((part, place) =>
        this.#trackFunction(part, toShortId(`${this.#path}#${label}#${String(place)}`)),
      ),
      hash,
      isEffect: names.length === 0,
      label,
      members,
      names: [...names],
      uses: listWords(rest),
    });
  }

  // Lets the function tell that it ran.
  #trackFunction(node: FunctionNode, id: string): CodePart['functions'][number] {
    const { body, end, start } = node;
    const text = this.#code.slice(start, end);
    const { loads, members } = readSyntax(node, { stopsAtFunctions: false });
    const call = `(globalThis.${RUNS_VARIABLE} ??= new Set()).add('${id}')`;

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

    return {
      hash: this.#hashCode(text),
      id,
      loads: [...loads],
      members,
      uses: listWords(text),
    };
  }

  #hashCode(text: string): string {
    return hashText(text.replaceAll(this.#id, ''));
  }
}

// Splits a module into its statements and functions, and adds the call that tells which functions ran.
export function readCodeParts(options: ModuleOptions): ParsedModule {
  return new ModuleReader(options).read(options.program);
}
