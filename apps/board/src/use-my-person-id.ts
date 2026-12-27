import { findMe } from './room-state.ts';
import { useRoom } from './room.ts';

// The ID that the server puts on the comments of this person.
export function useMyPersonId(): string | undefined {
  return useRoom((state) => findMe(state)?.personId);
}
