import type { VisitorWithHooks } from '@oxlint/plugins';

import { defineRule } from '@oxlint/plugins';

import { formatName, PREDICATE_PREFIXES, visitFunctionNames } from '#src/shared/function-names.ts';

// The single-word prepositions of English that a code name ends in. The particles of a phrasal
// verb, such as the `In` of `signIn` and the `Up` of `setUp`, stay out.
const PREPOSITIONS = [
  'Above',
  'After',
  'Against',
  'Amid',
  'Among',
  'Amongst',
  'As',
  'At',
  'Before',
  'Behind',
  'Below',
  'Beneath',
  'Beside',
  'Between',
  'Beyond',
  'By',
  'Despite',
  'During',
  'Except',
  'For',
  'From',
  'Inside',
  'Into',
  'Like',
  'Of',
  'On',
  'Onto',
  'Outside',
  'Per',
  'Since',
  'Than',
  'Throughout',
  'Till',
  'To',
  'Toward',
  'Towards',
  'Under',
  'Unlike',
  'Until',
  'Upon',
  'Versus',
  'Via',
  'With',
  'Within',
  'Without',
];

const TRAILING_PREPOSITION = new RegExp(`^[a-z][\\w$]*(?:${PREPOSITIONS.join('|')})$`, 'u');

const PREDICATE = new RegExp(`^(?:${PREDICATE_PREFIXES.join('|')})[A-Z]`, 'u');

// The `:focus-within` pseudo-class of CSS Selectors Level 4 names a platform state, so a name that
// mirrors it keeps its last word.
const PLATFORM_TERM = 'FocusWithin';

function endsInPreposition(name: string): boolean {
  return TRAILING_PREPOSITION.test(name) && !PREDICATE.test(name) && !name.endsWith(PLATFORM_TERM);
}

export const noTrailingPrepositionInFunctionNamesRule = defineRule({
  createOnce(context): VisitorWithHooks {
    return visitFunctionNames((named) => {
      if (endsInPreposition(named.name)) {
        context.report({
          data: { name: formatName(named) },
          messageId: 'trailingPreposition',
          node: named.key,
        });
      }
    });
  },
  meta: {
    docs: {
      description:
        'Disallow a function, a method, or a member that holds a function, whose name ends in a preposition.',
    },
    messages: {
      trailingPreposition:
        'Name `{{name}}` with a verb and the thing it takes, such as `toFieldError` or `waitForReleases`. A trailing preposition leaves out its object.',
    },
    type: 'suggestion',
  },
});
