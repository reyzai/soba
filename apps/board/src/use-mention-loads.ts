import { startTransition, useEffect } from 'react';

import { loadPeople } from './project-people.ts';
import { loadRunAgents } from './run-agents.ts';

// Loads whom a comment can mention each time that the list opens.
export function useMentionLoads(isOpen: boolean, board: string | undefined): void {
  // The app needs a second to look for the agents, so it starts before the first "@".
  useEffect(() => {
    startTransition(loadRunAgents);
  }, []);

  useEffect(() => {
    if (isOpen) {
      startTransition(async () => {
        await Promise.all([loadRunAgents(), board !== undefined && loadPeople(board)]);
      });
    }
  }, [board, isOpen]);
}
