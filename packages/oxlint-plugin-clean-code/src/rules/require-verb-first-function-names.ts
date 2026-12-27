import type { ESTree, VisitorWithHooks } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

import type { FunctionValue, NamedFunction } from '#src/shared/function-names.ts';

import {
  asFunction,
  formatName,
  PREDICATE_PREFIXES,
  visitFunctionNames,
} from '#src/shared/function-names.ts';

// The approved verbs of PowerShell, from `Get-Verb`, without the deprecated `Ping`.
// `ConvertFrom` and `ConvertTo` count as `convert`.
const POWERSHELL_VERBS = `
  add approve assert backup block build checkpoint clear close compare complete compress
  confirm connect convert copy debug deny deploy disable disconnect dismount edit enable
  enter exit expand export find format get grant group hide import initialize install
  invoke join limit lock measure merge mount move new open optimize out pop protect
  publish push read receive redo register remove rename repair request reset resize
  resolve restart restore resume revoke save search select send set show skip split
  start step stop submit suspend switch sync test trace unblock undo uninstall unlock
  unprotect unpublish unregister update use wait watch write
`;

// The verbs this repo uses beyond the PowerShell list. A word joins only when a reviewer approves it
// in a pull request, and only for a name that uses it as a verb.
const REPO_VERBS = `
  abort accept admit advance aim allow announce answer append apply archive arrive ask assemble assign
  attach autofill await begin bind call cancel cap capture carry change check choose claim clamp classify
  click clone collect compose compute consume continue count crash create decode define delete
  deliver describe diff dispose drain draw drop echo elapse emit encode end enroll equal exec execute
  exhaust expect expire extend fail fetch fill filter finish fit flatten flush focus follow force
  forward frame freeze generate go handle hash hold hydrate identify implement insert instrument
  intercept interpolate invite issue lag launch leave link lint list listen load log make map mark
  match migrate narrow need normalize notify observe parse pass paste pick pin place poll post
  preload presign press print probe process produce prove provide proxy pull purge put query raise rank
  record redact redirect refresh refuse reissue reject relabel relativize relay release render replace
  report require rescore resend respond resubmit retry return retype run schedule scope scroll serve
  settle sharpen shorten shut sign sleep solve spawn store stringify strip subscribe sweep take
  tally terminate touch track translate transmit truncate try unsubscribe unwrap upload upsert
  validate verify visit wake walk warn wire wrap
`;

const VERBS: ReadonlySet<string> = new Set(
  `${POWERSHELL_VERBS} ${REPO_VERBS}`.trim().split(/\s+/u),
);

// A first word that names no action yet reads as the operation: a handler (`on`), a conversion
// (`to`, `from`, `as`), a predicate (`is`, `has`, `can`, `should`) and a React hook (`use`).
const EXEMPT_FIRST_WORDS: ReadonlySet<string> = new Set([
  'on',
  'to',
  'from',
  'as',
  ...PREDICATE_PREFIXES,
  'should',
  'use',
]);

// A static factory on a class, as ECMAScript's `Array.of` and `Array.from`. Anywhere else the name
// is checked like any other.
const CLASS_FACTORY_NAMES: ReadonlySet<string> = new Set(['of', 'from']);

// Function and member names a library or a language idiom fixes, so the implementer cannot choose
// them.
const FIXED_FUNCTION_NAMES: ReadonlySet<string> = new Set([
  // Vitest `globalSetup`: the module exports `setup`.
  'setup',
  // Storybook's `Preview`: `beforeEach`.
  'beforeEach',
  // Oxlint's `createOnce` visitor: the `after` hook.
  'after',
  // React: the `children` prop, as a render prop.
  'children',
  // The shadcn/ui registry: every component imports `cn` from `lib/utils`.
  'cn',
  // Pino's logger, Yoga's `YogaLogger` and KafkaJS's `Logger`.
  'child',
  'error',
  'fatal',
  'info',
  // The GLSL built-in `smoothstep` of the Khronos GLSL specification: the Hermite step.
  'smoothstep',
  // OpenTelemetry's `NodeSDK`, `SpanExporter` and `MetricReader`.
  'shutdown',
  // Better Auth: `auth.handler`, a hook entry `{ matcher, handler }` and a plugin's `init(context)`.
  'handler',
  'matcher',
  'init',
]);

const FIRST_WORD = /^[a-z][\da-z]*/u;

// GraphQL Code Generator's resolver map types, such as `QueryResolvers` and `UserResolvers`.
const RESOLVERS_TYPE = /\b\w*Resolvers\b/u;

// Vite's and Rollup's plugin types. A plugin factory takes its plugin's name, as `mdx()` does.
const PLUGIN_TYPES: ReadonlySet<string> = new Set(['Plugin', 'PluginOption']);

// The declared return type of a function, a method signature or a function-typed member.
function readReturnType({ key, value }: NamedFunction): ESTree.TSTypeAnnotation | null | undefined {
  if (value !== null) {
    return value.returnType;
  }

  const member = key.parent;

  if (member.type === 'TSMethodSignature') {
    return member.returnType;
  }

  const type =
    member.type === 'TSPropertySignature' || member.type === 'PropertyDefinition'
      ? member.typeAnnotation?.typeAnnotation
      : null;

  return type?.type === 'TSFunctionType' ? type.returnType : null;
}

function returnsBoolean(named: NamedFunction): boolean {
  const type = readReturnType(named)?.typeAnnotation.type;

  return type === 'TSBooleanKeyword' || type === 'TSTypePredicate';
}

// A third-person form, such as `matches` or `needs`, names a predicate. It counts as its verb only
// when the declared return type is `boolean` or a type predicate, so a plural noun such as
// `records` does not pass.
function isVerb(word: string, named: NamedFunction): boolean {
  if (VERBS.has(word)) {
    return true;
  }

  const bases = [
    word.endsWith('ies') ? `${word.slice(0, -'ies'.length)}y` : '',
    word.endsWith('es') ? word.slice(0, -'es'.length) : '',
    word.endsWith('s') ? word.slice(0, -'s'.length) : '',
  ];

  return bases.some((base) => VERBS.has(base)) && returnsBoolean(named);
}

function returnsFunction(value: FunctionValue): boolean {
  if (value.body?.type !== 'BlockStatement') {
    return asFunction(value.body) !== null;
  }

  return value.body.body.some(
    (statement) => statement.type === 'ReturnStatement' && asFunction(statement.argument) !== null,
  );
}

function readTypeName(annotation: ESTree.TSTypeAnnotation | null | undefined): string {
  const type = annotation?.typeAnnotation;

  if (type?.type !== 'TSTypeReference' || type.typeName.type !== 'Identifier') {
    return '';
  }

  return type.typeName.name;
}

// Only a declared return type counts. Without type information, an inferred one is unknown.
function isPluginFactory({ value }: NamedFunction): boolean {
  return PLUGIN_TYPES.has(readTypeName(value?.returnType));
}

// A Paraglide message names a value: a member typed `MessageFunction`, or a function type that
// returns Paraglide's `LocalizedString`, with or without inputs.
function isMessageField({ key }: NamedFunction): boolean {
  const field = key.parent;
  const annotation = field.type === 'TSPropertySignature' ? field.typeAnnotation : null;
  const type = annotation?.typeAnnotation;

  if (type?.type === 'TSFunctionType') {
    return readTypeName(type.returnType) === 'LocalizedString';
  }

  return readTypeName(annotation) === 'MessageFunction';
}

function isClassMethod({ key }: NamedFunction): boolean {
  return key.parent.type === 'MethodDefinition' || key.parent.type === 'TSAbstractMethodDefinition';
}

function isExempt(word: string, named: NamedFunction): boolean {
  if (CLASS_FACTORY_NAMES.has(named.name)) {
    return isClassMethod(named) || named.isCallArgumentMember;
  }

  return (
    named.isCallArgumentMember ||
    isPluginFactory(named) ||
    isMessageField(named) ||
    FIXED_FUNCTION_NAMES.has(named.name) ||
    EXEMPT_FIRST_WORDS.has(word) ||
    isVerb(word, named)
  );
}

export const requireVerbFirstFunctionNamesRule = defineRule({
  createOnce(context): VisitorWithHooks {
    function callsParameter(value: FunctionValue): boolean {
      const variables = context.sourceCode.scopeManager.getDeclaredVariables(value);

      const parameters = variables.filter(({ defs }) =>
        defs.some(({ type }) => type === 'Parameter'),
      );

      return parameters.some(({ references }) =>
        references.some(
          ({ identifier }) =>
            identifier.parent.type === 'CallExpression' && identifier.parent.callee === identifier,
        ),
      );
    }

    // A resolver takes its SDL field name: a `const` or a resolver map member typed `…Resolvers`.
    function isResolver({ key }: NamedFunction): boolean {
      const declarator =
        key.parent.type === 'VariableDeclarator' ? key.parent : key.parent.parent?.parent;

      const annotation =
        declarator?.type === 'VariableDeclarator' ? declarator.id.typeAnnotation : null;

      return (
        annotation !== null &&
        annotation !== undefined &&
        RESOLVERS_TYPE.test(context.sourceCode.getText(annotation))
      );
    }

    // A `with…` wrapper returns a function or calls the callback it takes.
    function isWrapper(value: FunctionValue | null): boolean {
      return value !== null && (returnsFunction(value) || callsParameter(value));
    }

    return visitFunctionNames((named) => {
      const word = FIRST_WORD.exec(named.name)?.[0];

      if (word === undefined || isExempt(word, named) || isResolver(named)) {
        return;
      }

      if (word === 'with' && isWrapper(named.value)) {
        return;
      }

      context.report({
        data: { name: formatName(named) },
        messageId: word === 'with' ? 'withoutWrapper' : 'missingVerb',
        node: named.key,
      });
    });
  },
  meta: {
    docs: {
      description:
        'Require a function, a method, or a member that holds a function to start its name with a verb.',
    },
    messages: {
      missingVerb:
        'Start `{{name}}` with a verb that says what it does, such as `findCandidate` or `parseLocale`.',
      withoutWrapper:
        'Start `{{name}}` with a verb. A `with…` name is for a wrapper that returns a function or calls the callback it takes.',
    },
    type: 'suggestion',
  },
});
