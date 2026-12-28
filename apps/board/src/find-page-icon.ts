import type { ListedProject } from '#server/project.ts';

import { config } from './config.ts';

const ADD_EVENT = 'add-symbols';
const SYMBOLS_BY_TITLE = new Map(Object.entries(config.pageIcons));

declare global {
  interface WindowEventMap {
    [ADD_EVENT]: CustomEvent<readonly string[]>;
  }
}

// What a page without an icon of its own shows.
export const OTHER_PAGE_ICON = 'macwindow';

// The name of the icon in SF Symbols.
export function findPageIcon(title: string): string {
  return SYMBOLS_BY_TITLE.get(title) ?? OTHER_PAGE_ICON;
}

// The Mac app holds only the symbols of the board itself, and draws the others when a board names them.
export function requestIcons(projects: readonly Pick<ListedProject, 'symbol'>[]): void {
  const projectSymbols = projects.flatMap(({ symbol }) => symbol ?? []);
  const detail = [...new Set([...projectSymbols, ...SYMBOLS_BY_TITLE.values()])];

  globalThis.dispatchEvent(new CustomEvent(ADD_EVENT, { detail }));
}
