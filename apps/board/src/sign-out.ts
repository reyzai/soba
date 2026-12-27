import { isDesktopApp } from './is-desktop-app.ts';
import { showDialog } from './open-dialog.ts';

// Cloudflare Access has this path on each address that it protects.
const SIGN_OUT_PATH = '/cdn-cgi/access/logout';
const REQUEST_EVENT = 'sign-out';

declare global {
  interface WindowEventMap {
    [REQUEST_EVENT]: CustomEvent<(hasEnded: boolean) => void>;
  }
}

// The Mac app closes the board at a sign-out, so it asks first. A browser asks by itself when a comment
// is not sent.
export function startSignOut(): void {
  if (isDesktopApp()) {
    showDialog('sign-out');
  } else {
    location.assign(SIGN_OUT_PATH);
  }
}

// Asks the Mac app to forget the person. An answer comes only when the person is still signed in.
export function requestSignOut(onFail: () => void): void {
  globalThis.dispatchEvent(
    new CustomEvent<(hasEnded: boolean) => void>(REQUEST_EVENT, {
      detail: (hasEnded): void => {
        if (!hasEnded) {
          onFail();
        }
      },
    }),
  );
}
