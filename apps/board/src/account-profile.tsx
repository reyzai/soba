import type { JSX } from 'react';

import type { Account } from '#server/account.ts';

import { PersonAvatar } from './person-avatar.tsx';
import { toPersonStyle } from './person-color.ts';
import { findMe } from './room-state.ts';
import { useRoom } from './room.ts';

interface AccountProfileProps {
  readonly account: Account;
}

// The face is that of the header, so it is away while the board has no connection.
export function AccountProfile({ account }: AccountProfileProps): JSX.Element {
  const { email, name } = account;
  const me = useRoom(findMe);

  return (
    <div className="flex items-center gap-3 px-3">
      {me !== undefined && (
        <span className="flex" style={toPersonStyle(me.color)}>
          <PersonAvatar person={me} />
        </span>
      )}

      <div className="flex min-w-0 flex-col select-text">
        <span className="truncate font-medium">{name}</span>
        <span className="truncate text-sm text-muted-foreground">{email}</span>
      </div>
    </div>
  );
}
