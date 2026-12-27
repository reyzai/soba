import { config } from './config.ts';
import { isDesktopApp } from './is-desktop-app.ts';

// Whether this window shows only the way into the Mac app. A server always has TLS, and the board on a computer
// never has it, so that one stays in the browser.
export function opensInApp({ protocol }: Pick<URL, 'protocol'>): boolean {
  return config.appDownloadUrl !== undefined && protocol === 'https:' && !isDesktopApp();
}
