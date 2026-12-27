import type { JSX } from 'react';

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@soba/ui/components/ui/dropdown-menu';

import type { Participant } from './room-state.ts';

import { readAccount } from './account.ts';
import { showDialog, showSettingsPane } from './open-dialog.ts';
import { PersonAvatar } from './person-avatar.tsx';
import { toPersonStyle } from './person-color.ts';
import { startSignOut } from './sign-out.ts';
import { useFetch } from './use-fetch.ts';

interface AccountMenuProps {
  readonly person: Participant;
}

// The face of this person, with the menu of the board.
export function AccountMenu({ person }: AccountMenuProps): JSX.Element {
  const { color, name } = person;
  // The room tells it to nobody, so the server tells it to this person apart.
  const account = useFetch(readAccount);

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={`${name}, you`}
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
        style={toPersonStyle(color)}
      >
        <PersonAvatar person={person} />
      </DropdownMenuTrigger>

      <DropdownMenuContent align="end" className="min-w-52">
        <DropdownMenuGroup>
          <DropdownMenuLabel className="flex flex-col font-normal">
            <span className="truncate text-sm font-medium text-foreground">{name}</span>
            <span className="truncate">{account?.email}</span>
          </DropdownMenuLabel>

          <DropdownMenuSeparator />

          <DropdownMenuItem
            onClick={() => {
              showDialog('settings');
            }}
          >
            Settings
          </DropdownMenuItem>

          <DropdownMenuItem
            onClick={() => {
              showSettingsPane('shortcuts');
            }}
          >
            Keyboard shortcuts
          </DropdownMenuItem>
        </DropdownMenuGroup>

        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={startSignOut}>Sign out</DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
