import type { AtRule, ChildNode, Rule } from 'postcss';

import { parse } from 'postcss';
import selectorParser from 'postcss-selector-parser';

import type { StyleRule } from './code-map.ts';

import { hashText } from './hash-text.ts';

const NAME = /[\w-]+/gu;
const DEFINITIONS = new Set(['font-face', 'keyframes', 'property']);

function listNames(text: string): string[] {
  return [...new Set(text.match(NAME))];
}

function toRule(
  text: string,
  { classes = [], defines = null }: Partial<Pick<StyleRule, 'classes' | 'defines'>> = {},
): StyleRule {
  return { classes, defines, hash: hashText(text), uses: listNames(text) };
}

// A selector with a list shows its rule for each part of the list, so only a class of every part counts.
async function listClasses(selector: string): Promise<string[]> {
  const list = await selectorParser().ast(selector);

  const parts = list.map(
    (part) => new Set(part.nodes.flatMap((node) => (node.type === 'class' ? [node.value] : []))),
  );

  const [first = new Set<string>(), ...others] = parts;

  return [...others.reduce((shared, part) => shared.intersection(part), first)];
}

function readDefinition(rule: AtRule, context: string): StyleRule {
  return toRule(`${context}${rule.toString()}`, {
    defines: rule.name === 'font-face' ? null : rule.params,
  });
}

// A theme has hundreds of variables in one rule, and a page needs only some of them.
function readVariables({ nodes, selector }: Rule, context: string): StyleRule[] {
  return nodes.map((node) => {
    const defines = node.type === 'decl' && node.prop.startsWith('--') ? node.prop : null;

    return toRule(`${context}${selector}|${node.toString()}`, { defines });
  });
}

async function readNodes(nodes: readonly ChildNode[], context: string): Promise<StyleRule[]> {
  const rules = await Promise.all(
    nodes.map(async (node) => {
      if (node.type === 'comment') {
        return [];
      }

      if (node.type === 'atrule') {
        return node.nodes === undefined || DEFINITIONS.has(node.name)
          ? readDefinition(node, context)
          : readNodes(node.nodes, `${context}@${node.name} ${node.params}|`);
      }

      const classes = node.type === 'rule' ? await listClasses(node.selector) : [];

      return node.type === 'rule' && classes.length === 0
        ? readVariables(node, context)
        : toRule(`${context}${node.toString()}`, { classes });
    }),
  );

  return rules.flat();
}

// Splits a style sheet into the parts that a page can have or not have.
export async function readStyleRules(css: string): Promise<StyleRule[]> {
  return readNodes(parse(css).nodes, '');
}
