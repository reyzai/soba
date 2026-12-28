import { useBoard } from './board-context.ts';
import { LOCAL_PERSON_ID } from './local-board.ts';
import { findMe } from './room-state.ts';
import { useRoom } from './room.ts';

// The ID that the comments of this person have.
export function useMyPersonId(): string | undefined {
  const { name: board } = useBoard();
  const signedInId = useRoom((state) => findMe(state)?.personId);

  return board === undefined ? LOCAL_PERSON_ID : signedInId;
}
