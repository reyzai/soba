import { useSyncExternalStore } from 'react';

import type { Appearance } from './settings.ts';

import { APPEARANCES } from './settings.ts';

const CHANGE_EVENT = 'change-appearance';

declare global {
  interface WindowEventMap {
    [CHANGE_EVENT]: CustomEvent<Appearance>;
  }
}

function readAppearance(): Appearance {
  const { appAppearance } = document.documentElement.dataset;

  return APPEARANCES.find(({ value }) => value === appAppearance)?.value ?? 'system';
}

function watchAppearance(onChange: () => void): () => void {
  const observer = new MutationObserver(onChange);

  observer.observe(document.documentElement, { attributeFilter: ['data-app-appearance'] });

  return () => {
    observer.disconnect();
  };
}

// The look of the Mac app. The app keeps it, and it writes each change on the root element, also one from
// the menu bar.
export function useAppAppearance(): Appearance {
  return useSyncExternalStore(watchAppearance, readAppearance);
}

// The app listens on the window of the board alone. A page has another origin, so it cannot send the event.
export function changeAppAppearance(appearance: Appearance): void {
  globalThis.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: appearance }));
}
