import type { ESTree, VisitorWithHooks } from '@oxlint/plugins';

export type FunctionValue = ESTree.ArrowFunctionExpression | ESTree.Function;

// A function, a method, or a member that holds a function. A signature has no `value`.
export interface NamedFunction {
  readonly key: ESTree.BindingIdentifier | ESTree.PropertyKey;
  readonly name: string;
  readonly value: FunctionValue | null;
  readonly isCallArgumentMember: boolean;
}

// A predicate names a relation or a state, as ECMAScript's `isPrototypeOf` and `hasOwn` do.
export const PREDICATE_PREFIXES: readonly string[] = ['is', 'has', 'can'];

// Member names that ECMAScript, the DOM, Service Workers, lodash or Cloudflare Turnstile fix, such as the iterator's `next`
// and Turnstile's `ready(callback)`, so an implementer keeps them. A free function with one of these names names its object
// instead.
const FIXED_MEMBER_NAMES: ReadonlySet<string> = new Set([
  'charAt',
  'charCodeAt',
  'codePointAt',
  'countBy',
  'getPrototypeOf',
  'groupBy',
  'indexOf',
  'insertBefore',
  'keyBy',
  'lastIndexOf',
  'maxBy',
  'minBy',
  'next',
  'orderBy',
  'ready',
  'scrollBy',
  'scrollTo',
  'setPrototypeOf',
  'sortBy',
  'sumBy',
  'uniqBy',
  'valueOf',
  'waitUntil',
]);

export function asFunction(node: ESTree.Node | null | undefined): FunctionValue | null {
  if (node?.type === 'ArrowFunctionExpression' || node?.type === 'FunctionExpression') {
    return node;
  }

  return null;
}

// The name as the source spells it, with the `#` of a private member.
export function formatName({ key, name }: NamedFunction): string {
  return key.type === 'PrivateIdentifier' ? `#${name}` : name;
}

function readKeyName(key: ESTree.BindingIdentifier | ESTree.PropertyKey): string {
  return key.type === 'Identifier' || key.type === 'PrivateIdentifier' ? key.name : '';
}

function hasFunctionType(annotation: ESTree.TSTypeAnnotation | null | undefined): boolean {
  return annotation?.typeAnnotation.type === 'TSFunctionType';
}

// The callee's contract names every member of an argument's object literal, at any depth, as in
// `createSchema({ resolvers: { Query: { hello } } })`.
function isPassedToCall(object: ESTree.Node): boolean {
  let outer = object;

  while (outer.type === 'ObjectExpression' && outer.parent.type === 'Property') {
    outer = outer.parent.parent;
  }

  return (
    outer.type === 'ObjectExpression' &&
    (outer.parent.type === 'CallExpression' || outer.parent.type === 'NewExpression')
  );
}

// A typed object literal, annotated or under `satisfies`, follows the names of its type. The rules
// check the type's declaration.
function isTypedLiteral(object: ESTree.Node): boolean {
  if (object.type !== 'ObjectExpression') {
    return false;
  }

  const { parent } = object;

  if (parent.type === 'TSSatisfiesExpression') {
    return true;
  }

  return (
    parent.type === 'VariableDeclarator' &&
    parent.id.typeAnnotation !== null &&
    parent.id.typeAnnotation !== undefined
  );
}

export function visitFunctionNames(check: (named: NamedFunction) => void): VisitorWithHooks {
  function checkDeclaration(key: ESTree.BindingIdentifier, value: FunctionValue): void {
    check({ key, name: key.name, value, isCallArgumentMember: false });
  }

  function checkMember(named: NamedFunction): void {
    if (!FIXED_MEMBER_NAMES.has(named.name)) {
      check(named);
    }
  }

  function checkMethod(node: ESTree.MethodDefinition | ESTree.TSMethodSignature): void {
    // An `override` method takes its name from the base class, as Testcontainers' `containerStarted`.
    const overrides = node.type === 'MethodDefinition' && node.override === true;

    if (node.kind === 'method' && !node.computed && !overrides) {
      const value = node.type === 'TSMethodSignature' ? null : node.value;

      checkMember({
        key: node.key,
        name: readKeyName(node.key),
        value,
        isCallArgumentMember: false,
      });
    }
  }

  function checkField(node: ESTree.PropertyDefinition | ESTree.TSPropertySignature): void {
    const value = node.type === 'PropertyDefinition' ? asFunction(node.value) : null;

    if (!node.computed && (value !== null || hasFunctionType(node.typeAnnotation))) {
      checkMember({
        key: node.key,
        name: readKeyName(node.key),
        value,
        isCallArgumentMember: false,
      });
    }
  }

  return {
    FunctionDeclaration(node) {
      if (node.id !== null) {
        checkDeclaration(node.id, node);
      }
    },
    MethodDefinition: checkMethod,
    Property(node) {
      const value = asFunction(node.value);

      if (
        node.kind === 'init' &&
        !node.computed &&
        value !== null &&
        !isTypedLiteral(node.parent)
      ) {
        const isCallArgumentMember = isPassedToCall(node.parent);

        checkMember({ key: node.key, name: readKeyName(node.key), value, isCallArgumentMember });
      }
    },
    PropertyDefinition: checkField,
    TSAbstractMethodDefinition: checkMethod,
    TSAbstractPropertyDefinition: checkField,
    TSMethodSignature: checkMethod,
    TSPropertySignature: checkField,
    VariableDeclarator(node) {
      const { id, init, parent } = node;
      const isConst = parent.type === 'VariableDeclaration' && parent.kind === 'const';
      const value = asFunction(init);

      if (isConst && id.type === 'Identifier' && value !== null) {
        checkDeclaration(id, value);
      }
    },
  };
}
