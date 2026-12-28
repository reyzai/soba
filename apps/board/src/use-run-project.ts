import type { RunProject } from '@soba/desktop/shell';

import { findProjectId } from '#server/project-board.ts';

import { useBoard } from './board-context.ts';
import { config } from './config.ts';
import { useOpenProject } from './open-project.ts';

// The project that the agents of this person work for. The settings name it when the server did not list its projects.
export function useRunProject(): RunProject {
  const { name: board } = useBoard();
  const project = useOpenProject()?.project;

  return project === undefined
    ? { id: board === undefined ? null : findProjectId(board), name: config.name }
    : { id: project.id, name: project.name };
}
