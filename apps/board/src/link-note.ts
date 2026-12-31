import { useSyncExternalStore } from 'react';

import { ExternalStore } from './external-store.ts';

const NOTE_MS = 6000;
const LONGEST_PATH = 60;

const store = new ExternalStore<{ readonly text: string | null }>({ text: null });
let timer: ReturnType<typeof setTimeout> | undefined = undefined;

function showNote(text: string): void {
  clearTimeout(timer);
  store.update({ text });

  timer = setTimeout(() => {
    store.update({ text: null });
  }, NOTE_MS);
}

// The path comes from a page, so it can have any length.
export function reportMissingPage(path: string): void {
  const shown = path.length > LONGEST_PATH ? `${path.slice(0, LONGEST_PATH)}…` : path;

  showNote(`No page of the board stands for ${shown}. Name one in "routes" of soba.config.json.`);
}

// The browser does not say where the page went.
export function reportLeftPage(): void {
  showNote('The page went to an address that the board does not have, so it starts again.');
}

export function useLinkNote(): string | null {
  return useSyncExternalStore(store.subscribe, () => store.state.text);
}
