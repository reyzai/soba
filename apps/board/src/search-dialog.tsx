import type { JSX } from 'react';

import { CommandDialog } from '@soba/ui/components/ui/command';
import { useSidebar } from '@soba/ui/components/ui/sidebar';

import type { Stories } from './screens.ts';

import { closeDialog, useOpenDialog } from './open-dialog.ts';
import { SearchResults } from './search-results.tsx';

interface SearchDialogProps {
  readonly stories: Stories;
}

// The dialog unmounts its content on close, so the search opens with an empty field each time.
export function SearchDialog({ stories }: SearchDialogProps): JSX.Element {
  const isOpen = useOpenDialog() === 'search';
  const { setOpenMobile } = useSidebar();

  return (
    <CommandDialog
      className="top-24 sm:max-w-xl"
      onOpenChange={closeDialog}
      open={isOpen}
      title="Search flows, pages and states"
    >
      <SearchResults
        stories={stories}
        onPick={() => {
          closeDialog();
          setOpenMobile(false);
        }}
      />
    </CommandDialog>
  );
}
