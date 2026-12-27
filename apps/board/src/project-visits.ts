import { z } from 'zod';

import { readSavedChoice, saveChoice } from './saved-choice.ts';

const STORAGE_KEY = 'soba-project-visits';

const VISIT = z.object({
  board: z.string(),
  // The part of the address after the board.
  place: z.string().regex(/^(?:#|$)/u),
});

type ProjectVisit = z.infer<typeof VISIT>;

const VISITS = z.record(z.string(), VISIT);

// The last address of each project that this browser opened, by the ID of the project.
export function readProjectVisits(): Readonly<Record<string, ProjectVisit>> {
  return readSavedChoice(VISITS, STORAGE_KEY) ?? {};
}

export function readProjectVisit(projectId: string): ProjectVisit | undefined {
  return new Map(Object.entries(readProjectVisits())).get(projectId);
}

export function saveProjectVisit(projectId: string, visit: ProjectVisit): void {
  saveChoice(STORAGE_KEY, JSON.stringify({ ...readProjectVisits(), [projectId]: visit }));
}
