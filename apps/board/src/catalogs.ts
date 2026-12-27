import type { Catalogs } from '@soba/bridge/message-texts';

import { CATALOGS, TEXTS_FILE } from '@soba/bridge/message-texts';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { readJson, StoriesError } from './screens.ts';

// The messages of each Storybook that a person opened in the Text mode, by the address of the file. A file
// that did not load has none.
const store = new ExternalStore<ReadonlyMap<string, Catalogs | null>>(new Map());
const loading = new Map<string, Promise<Catalogs | null>>();

// The build puts the file beside the page of the stories.
function toCatalogsUrl(storyUrl: string): string {
  return new URL(TEXTS_FILE, storyUrl).href;
}

// A Storybook without the file has no texts to change, and that is no failure.
async function readCatalogs(url: string): Promise<Catalogs | null> {
  try {
    return await readJson(url, CATALOGS);
  } catch (error) {
    return error instanceof StoriesError && error.problem === 'missing' ? {} : null;
  }
}

// Null when the file did not load.
export async function loadCatalogs(storyUrl: string): Promise<Catalogs | null> {
  const url = toCatalogsUrl(storyUrl);
  const known = store.state.get(url);

  if (known) {
    return known;
  }

  const reading = loading.get(url) ?? readCatalogs(url);

  loading.set(url, reading);

  const catalogs = await reading;

  // Two cards can wait for the same file.
  if (loading.delete(url)) {
    store.update(new Map(store.state).set(url, catalogs));
  }

  return catalogs;
}

// Undefined until the file is here, and null when it did not load.
export function useCatalogs(storyUrl: string): Catalogs | null | undefined {
  const url = toCatalogsUrl(storyUrl);

  return useExternalStore(store, (catalogs) => catalogs.get(url));
}

export function useHaveCatalogsFailed(): boolean {
  return useExternalStore(store, (catalogs) => [...catalogs.values()].includes(null));
}
