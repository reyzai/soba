import type { JSX } from 'react';

import { useBoard } from './board-context.ts';
import { BoardDetails } from './board-details.tsx';
import { SignedInAccount } from './signed-in-account.tsx';

// Who looks at the board, and which board it is. Nothing here can be edited.
export function AccountPane(): JSX.Element {
  const { name: openBoard } = useBoard();

  if (openBoard !== undefined) {
    return <SignedInAccount openBoard={openBoard} />;
  }

  return (
    <>
      <p className="px-3 text-sm text-muted-foreground">
        Nobody is signed in. This board runs on your computer alone.
      </p>

      <BoardDetails board={null} />
    </>
  );
}
