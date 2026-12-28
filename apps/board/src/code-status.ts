import type { TextEdit } from '#server/text-edit.ts';

import { useBoard } from './board-context.ts';
import { config } from './config.ts';
import { useRoom } from './room.ts';
import { useMyPersonId } from './use-my-person-id.ts';

// Where a new text of a live board stands on its way into the code of the person who shares the board.
export type CodeStatus = 'in-code' | 'left-out' | 'waiting';

export function findCodeStatus({ codeRefusal, codeText, conflict, to }: TextEdit): CodeStatus {
  if (conflict !== null || codeRefusal !== null) {
    return 'left-out';
  }

  return codeText === to ? 'in-code' : 'waiting';
}

// Whom or what the new texts of a live board wait for, or nothing while its share runs. The person who shares the
// board reads the command.
export function useAwaitedShare(): string | null {
  const { owner } = useBoard();
  const isShareRunning = useRoom((state) => state.isShareRunning);
  const myPersonId = useMyPersonId();

  if (isShareRunning || owner === null) {
    return null;
  }

  return owner.id === myPersonId ? `“${config.commands.publish}”` : owner.name;
}
