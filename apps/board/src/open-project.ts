import { createContext, use } from 'react';

import type { Project } from './projects-context.ts';

export interface OpenProject {
  readonly project: Pick<Project, 'hasNamesake' | 'id' | 'name' | 'symbol'>;
  // Null for the board of a computer, which no server holds.
  readonly serverName: string | null;
}

export const OpenProjectContext = createContext<OpenProject | null>(null);

// Null for a board whose server did not list its projects.
export function useOpenProject(): OpenProject | null {
  return use(OpenProjectContext);
}
