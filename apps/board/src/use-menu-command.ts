import { useEffect, useEffectEvent } from 'react';

import { hasDialogLayer } from './layers.ts';

// The items for the board in the menu bar of the Mac app.
type MenuCommand =
  'comments' | 'full-height' | 'present' | 'search' | 'settings' | 'shortcuts' | 'sidebar' | 'size';

interface MenuCommandDetail {
  readonly command: MenuCommand;
  // The name of a size, for the command `size` alone.
  readonly size?: string;
}

declare global {
  interface WindowEventMap {
    'menu-command': CustomEvent<MenuCommandDetail>;
  }
}

// The app dispatches the event on the window of the board after a press on an item. A page has another origin,
// so it cannot send one. Under an open dialog the items do nothing, as a press beside the dialog.
export function useMenuCommand(command: MenuCommand, run: (size?: string) => void): void {
  const takeCommand = useEffectEvent(({ detail }: CustomEvent<MenuCommandDetail>) => {
    if (detail.command === command && !hasDialogLayer()) {
      run(detail.size);
    }
  });

  useEffect(() => {
    const untilUnmount = new AbortController();

    globalThis.addEventListener('menu-command', takeCommand, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);
}
