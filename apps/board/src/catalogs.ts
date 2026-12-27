import type { Catalogs } from '@soba/bridge/message-texts';

import { CATALOGS, TEXTS_FILE } from '@soba/bridge/message-texts';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { readJson, StoriesError } from './screens.ts';

// The messages of each Storybook that a person opened in the Text mode, by the address of the file. A file
// that did not load has none.
const store = new ExternalStore<ReadonlyMap<string, Catalogs | null>>(new Map());
const loading = new Set<string>();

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

export async function loadCatalogs(storyUrl: string): Promise<void> {
  const url = toCatalogsUrl(storyUrl);

  if (loading.has(url) || store.state.get(url)) {
    return;
  }

  loading.add(url);

  const catalogs = await readCatalogs(url);

  loading.delete(url);
  store.update(new Map(store.state).set(url, catalogs));
}

// Undefined until the file is here, and null when it did not load.
export function useCatalogs(storyUrl: string): Catalogs | null | undefined {
  const url = toCatalogsUrl(storyUrl);

  return useExternalStore(store, (catalogs) => catalogs.get(url));
}

export function useHaveCatalogsFailed(): boolean {
  return useExternalStore(store, (catalogs) => [...catalogs.values()].includes(null));
}
