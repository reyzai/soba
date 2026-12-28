import { toProjectId } from './new-project.ts';

// What the person typed about a new project, and how far they are.
export interface ProjectDraft {
  // The ID in the text that the person copied last. The page waits for its first board.
  readonly copiedId: string | null;
  readonly name: string;
  // Null while the ID follows the name.
  readonly typedId: string | null;
}

export const EMPTY_DRAFT: ProjectDraft = { copiedId: null, name: '', typedId: null };

export function readDraftId({ name, typedId }: ProjectDraft): string {
  return typedId ?? toProjectId(name);
}
