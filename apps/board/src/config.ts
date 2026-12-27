import { CLIENT_CONFIG } from '@soba/config';

declare global {
  var sobaConfig: unknown;
}

// What the team chose in `soba.config.json`, as far as the board shows it. The server writes it into the page.
export const config = CLIENT_CONFIG.parse(globalThis.sobaConfig);
