import type { JSX } from 'react';

import { SidebarMenuButton } from '@soba/ui/components/ui/sidebar';
import { cn } from '@soba/ui/lib/utils';

import { showDialog } from './open-dialog.ts';
import { readSearchShortcut } from './read-search-shortcut.ts';
import { SidebarIcon } from './sidebar-icon.tsx';
import { sidebarRowVariants } from './sidebar-row-variants.ts';

// It looks like a field, and the dialog that it opens holds the field itself.
export function SearchButton(): JSX.Element {
  return (
    <SidebarMenuButton
      className={cn(
        sidebarRowVariants(),
        'bg-raised text-muted-foreground shadow-raised hover:bg-raised hover:text-muted-foreground active:bg-raised-pressed',
      )}
      onClick={() => {
        showDialog('search');
      }}
    >
      <SidebarIcon symbol="magnifyingglass" />
      <span className="flex-1">Search</span>

      <kbd aria-hidden className="font-sans text-xs">
        {readSearchShortcut()}
      </kbd>
    </SidebarMenuButton>
  );
}
