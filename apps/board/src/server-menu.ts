const SHOW_EVENT = 'show-server-menu';

// Between the button and the menu, which the app draws.
const GAP_PX = 4;

// A row ends this far from the edge of its own menu.
const ROW_INSET_PX = 8;

declare global {
  interface WindowEventMap {
    [SHOW_EVENT]: CustomEvent<{ readonly x: number; readonly y: number }>;
  }
}

// The Mac app sets the attribute before the board starts. A browser and an older app have none.
export function hasServerMenu(): boolean {
  return document.documentElement.dataset['serverMenu'] !== undefined;
}

// Asks the Mac app for its menu of the servers. It opens only within a press of the person, so nothing may wait
// before this call. The app gives no answer, because the page may not know the other servers.
export function showServerMenu(button: Element, side: 'below' | 'beside'): void {
  const { bottom, left, right, top } = button.getBoundingClientRect();

  const detail =
    side === 'below' ? { x: left, y: bottom + GAP_PX } : { x: right + ROW_INSET_PX, y: top };

  globalThis.dispatchEvent(new CustomEvent(SHOW_EVENT, { detail }));
}
