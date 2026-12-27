import type { ESTree } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

const FORBIDDEN_SYMBOL_NAME = 'shape';

function containsForbiddenSymbolName(name: string): boolean {
  return name.toLowerCase().includes(FORBIDDEN_SYMBOL_NAME);
}

/** Return whether an identifier names a statically accessed member owned by another value. */
function isBorrowedMemberName(node: ESTree.Node): boolean {
  const parent = node.parent;
  if (parent === null || parent.type !== 'MemberExpression') return false;
  return parent.property === node && parent.computed === false;
}

/*
 * Return whether an identifier names an attribute of a JSX element. It names the API of the
 * component it sits on, as `<Bar shape={...} />` names Recharts' prop, so the props declaration of
 * our own component still reports where it is declared. ESLint's `id-denylist` skips such names
 * "so you can still use objects you do not have control over".
 */
function isJsxAttributeName(node: ESTree.Node): boolean {
  const parent = node.parent;

  return parent !== null && parent.type === 'JSXAttribute' && parent.name === node;
}

/** Ban the case-insensitive substring "shape" in every JavaScript and TypeScript symbol name. */
export const noForbiddenTermInSymbolNamesRule = defineRule({
  meta: {
    type: 'problem',
    docs: {
      description:
        'Disallow the case-insensitive substring "shape" in JavaScript, TypeScript, private, and JSX symbol names. A JSX attribute name and a borrowed member name stay free, as they name another API.',
    },
    messages: {
      forbiddenSymbolName:
        'Rename symbol "{{name}}" for its domain role; "shape" describes structure rather than ownership.',
    },
  },
  createOnce(context) {
    const reportForbiddenSymbolName = (node: ESTree.Node & { name: string }) => {
      if (
        !containsForbiddenSymbolName(node.name) ||
        isBorrowedMemberName(node) ||
        isJsxAttributeName(node)
      ) {
        return;
      }
      context.report({
        node,
        messageId: 'forbiddenSymbolName',
        data: { name: node.name },
      });
    };

    return {
      Identifier: reportForbiddenSymbolName,
      PrivateIdentifier: reportForbiddenSymbolName,
      JSXIdentifier: reportForbiddenSymbolName,
    };
  },
});
