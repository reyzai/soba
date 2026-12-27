import { defineConfig } from 'oxlint';

import { CATEGORIES, ENV, IGNORE_PATTERNS, JS_PLUGINS, OPTIONS, PLUGINS } from './base.ts';
import { FRONTEND_OVERRIDES } from './overrides/frontend.ts';
import { TOOL_ENTRY_POINT_OVERRIDES } from './overrides/tool-entry-points.ts';
import { WORKSPACE_FILE_OVERRIDES } from './overrides/workspace-files.ts';
import { RULES } from './rules.ts';
import { SETTINGS } from './settings.ts';

// A later override wins over an earlier one, so the order of the three lists is behaviour.
export const config = defineConfig({
  categories: CATEGORIES,
  env: ENV,
  ignorePatterns: IGNORE_PATTERNS,
  jsPlugins: JS_PLUGINS,
  options: OPTIONS,
  overrides: [...FRONTEND_OVERRIDES, ...TOOL_ENTRY_POINT_OVERRIDES, ...WORKSPACE_FILE_OVERRIDES],
  plugins: PLUGINS,
  rules: RULES,
  settings: SETTINGS,
});
