import type { JSX } from 'react';

import type { Stories } from './screens.ts';

import { DeletedThreadDialog } from './deleted-thread-dialog.tsx';
import { useDeletedThreadDraftName } from './drafts.ts';
import { SearchDialog } from './search-dialog.tsx';
import { SettingsDialog } from './settings-dialog.tsx';
import { SignOutDialog } from './sign-out-dialog.tsx';

interface BoardDialogsProps {
  readonly stories: Stories;
}

export function BoardDialogs({ stories }: BoardDialogsProps): JSX.Element {
  const deletedThreadDraft = useDeletedThreadDraftName();

  return (
    <>
      {deletedThreadDraft !== undefined && (
        <DeletedThreadDialog draftName={deletedThreadDraft} key={deletedThreadDraft} />
      )}

      <SearchDialog stories={stories} />
      <SettingsDialog />
      <SignOutDialog />
    </>
  );
}
