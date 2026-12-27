import type { JSX } from 'react';

import { Skeleton } from '@soba/ui/components/ui/skeleton';

import { AccountProfile } from './account-profile.tsx';
import { readAccount } from './account.ts';
import { BoardDetails } from './board-details.tsx';
import { readBoards } from './boards.ts';
import { SessionDetails } from './session-details.tsx';
import { useFetch } from './use-fetch.ts';

interface SignedInAccountProps {
  readonly openBoard: string;
}

export function SignedInAccount({ openBoard }: SignedInAccountProps): JSX.Element {
  // The board switch keeps the list of its last opening, so the publish time comes from a new one.
  const answers = useFetch(async () => Promise.all([readAccount(), readBoards()]));

  if (answers === undefined) {
    return <Skeleton className="h-10 shrink-0" />;
  }

  const [account, boards] = answers;

  return (
    <>
      {account === null ? (
        <p className="px-3 text-sm text-muted-foreground" role="alert">
          Your account did not load. Load the page again.
        </p>
      ) : (
        <>
          <AccountProfile account={account} />
          <SessionDetails expiresAt={account.expiresAt} />
        </>
      )}

      <BoardDetails board={boards?.find(({ name }) => name === openBoard) ?? null} />
    </>
  );
}
