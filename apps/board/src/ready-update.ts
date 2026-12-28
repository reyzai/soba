import { useSyncExternalStore } from 'react';

import { watchRootAttribute } from './watch-root-attribute.ts';

const REQUEST_EVENT = 'restart-to-update';

declare global {
  interface WindowEventMap {
    [REQUEST_EVENT]: CustomEvent<(isRestarting: boolean) => void>;
  }
}

function watchReadyVersion(onChange: () => void): () => void {
  return watchRootAttribute('data-ready-version', onChange);
}

function readReadyVersion(): string | null {
  return document.documentElement.dataset['readyVersion'] ?? null;
}

// The version that the Mac app loaded and checked, and that its next restart installs.
export function useReadyVersion(): string | null {
  return useSyncExternalStore(watchReadyVersion, readReadyVersion);
}

// Asks the Mac app to restart. The app itself warns about a text that nobody sent, on this board or on another
// one, and it tells why an update did not install.
export function requestRestart(onStay: () => void): void {
  globalThis.dispatchEvent(
    new CustomEvent(REQUEST_EVENT, {
      detail: (isRestarting: boolean): void => {
        if (!isRestarting) {
          onStay();
        }
      },
    }),
  );
}
