// The name of a board of a project starts with the ID of the project. The boards of the default project have
// names without one, as each board had before there were projects. No ID is `branch` or `live`.
const PROJECT = /^(?!(?:branch|live):)(?<id>[a-z][\da-z-]*):/u;

// Null for a board of the default project.
export function findProjectId(boardName: string): string | null {
  return PROJECT.exec(boardName)?.groups?.['id'] ?? null;
}

// What the name says without its project.
export function dropProjectId(boardName: string): string {
  return boardName.replace(PROJECT, '');
}

export function toProjectBoard(projectId: string | null, boardName: string): string {
  return projectId === null ? boardName : `${projectId}:${boardName}`;
}
