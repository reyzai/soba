import type { ClientConfig, Config } from '@soba/config';

import { CLIENT_CONFIG, CONFIG_FILE } from '@soba/config';

const CONFIG_PLACEHOLDER = `<!-- ${CONFIG_FILE} -->`;

// Without the settings, the board fails when it loads.
export function requireConfigPlaceholder(page: string): void {
  if (!page.includes(CONFIG_PLACEHOLDER)) {
    throw new Error(`The page of the board has no ${CONFIG_PLACEHOLDER} for the settings.`);
  }
}

// Writes the settings into the page, so the board has them at its first paint and asks for no file.
export function addConfigToPage(page: string, config: ClientConfig | Config): string {
  requireConfigPlaceholder(page);

  // No text of a setting may end the script.
  const settings = JSON.stringify(CLIENT_CONFIG.parse(config)).replaceAll('<', String.raw`\u003c`);

  const script = [
    '<script>',
    `globalThis.sobaConfig = ${settings};`,
    'document.title = globalThis.sobaConfig.name;',
    '</script>',
  ].join('\n');

  return page.replace(CONFIG_PLACEHOLDER, () => script);
}
