import type { JSX } from 'react';

import type { ProjectList } from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import type { WatchStories } from './use-stories.ts';

import { Board } from './board.tsx';
import { findSiblingBoards } from './boards.ts';
import { EmptyProject } from './empty-project.tsx';
import { ProjectsProvider } from './projects-provider.tsx';
import { findOpenProject, isEmptyProject } from './projects.ts';

interface ServerPageProps {
  // The boards of all projects.
  readonly boards: readonly PublishedBoard[];
  readonly list: ProjectList;
  readonly openBoard: string;
  readonly watchStories: WatchStories;
}

// The page of a server: the open board, or a project whose boards are gone.
export function ServerPage(props: ServerPageProps): JSX.Element {
  const { boards, list, openBoard, watchStories } = props;
  const openProject = findOpenProject(list.projects);

  const board = (
    <Board
      boards={findSiblingBoards(boards, openBoard)}
      openBoard={openBoard}
      watchStories={watchStories}
    />
  );

  if (openProject === undefined) {
    return board;
  }

  const isEmpty = isEmptyProject(openProject, list.projects);

  return (
    <ProjectsProvider
      boards={boards}
      list={list}
      openBoard={isEmpty ? undefined : openBoard}
      openProject={openProject}
    >
      {isEmpty ? <EmptyProject endedAt={openProject.endedAt ?? ''} /> : board}
    </ProjectsProvider>
  );
}
