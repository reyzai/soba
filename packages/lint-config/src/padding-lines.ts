import type { DummyRule } from 'oxlint';

const DECLARATIONS = ['const', 'let', 'var'];
const SINGLE_LINE_DECLARATIONS = ['singleline-const', 'singleline-let', 'singleline-var'];
const MULTI_LINE_STATEMENTS = ['multiline-const', 'multiline-let', 'multiline-expression'];

const EXPORTED_FUNCTION = {
  selector: "ExportNamedDeclaration[declaration.type='FunctionDeclaration']",
};

const EXPORTED_CLASS = { selector: "ExportNamedDeclaration[declaration.type='ClassDeclaration']" };

const MULTI_LINE_EXPORTED_CONSTANT = {
  lineMode: 'multiline',
  selector: "ExportNamedDeclaration[declaration.type='VariableDeclaration']",
};

// The last configuration that matches a pair of statements wins, so the order is behaviour.
export const PADDING_LINES = [
  'error',
  { blankLine: 'always', next: '*', prev: DECLARATIONS },
  { blankLine: 'any', next: SINGLE_LINE_DECLARATIONS, prev: SINGLE_LINE_DECLARATIONS },
  { blankLine: 'always', next: 'return', prev: '*' },
  { blankLine: 'always', next: 'block-like', prev: '*' },
  { blankLine: 'always', next: '*', prev: 'block-like' },
  { blankLine: 'always', next: '*', prev: MULTI_LINE_STATEMENTS },
  { blankLine: 'always', next: MULTI_LINE_STATEMENTS, prev: '*' },

  {
    blankLine: 'always',
    next: '*',
    prev: { selector: "ExpressionStatement[expression.callee.type='Super']" },
  },

  { blankLine: 'always', next: '*', prev: MULTI_LINE_EXPORTED_CONSTANT },
  { blankLine: 'always', next: MULTI_LINE_EXPORTED_CONSTANT, prev: '*' },

  {
    blankLine: 'always',
    next: [
      'function',
      'class',
      EXPORTED_FUNCTION,
      EXPORTED_CLASS,
      { selector: 'ExportDefaultDeclaration' },
    ],
    prev: '*',
  },

  // An act and the assertions that read it sit in two groups.
  {
    blankLine: 'always',
    next: { selector: "ExpressionStatement:has(CallExpression[callee.name='expect'])" },
    prev: { selector: "ExpressionStatement:not(:has(CallExpression[callee.name='expect']))" },
  },

  {
    blankLine: 'always',
    next: '*',
    prev: ['function', 'class', EXPORTED_FUNCTION, EXPORTED_CLASS],
  },
] satisfies DummyRule;
