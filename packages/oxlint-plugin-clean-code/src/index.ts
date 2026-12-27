import { eslintCompatPlugin } from '@oxlint/plugins';

import { noTrailingPrepositionInFunctionNamesRule } from '#src/rules/no-trailing-preposition-in-function-names.ts';
import { requireVerbFirstFunctionNamesRule } from '#src/rules/require-verb-first-function-names.ts';

const cleanCodePlugin = eslintCompatPlugin({
  meta: { name: 'clean-code' },
  rules: {
    'no-trailing-preposition-in-function-names': noTrailingPrepositionInFunctionNamesRule,
    'require-verb-first-function-names': requireVerbFirstFunctionNamesRule,
  },
});

export default cleanCodePlugin;
