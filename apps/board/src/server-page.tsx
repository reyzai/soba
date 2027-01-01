import type { JSX } from 'react';

import type { ProjectList } from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import type { WatchStories } from './use-stories.ts';

import { BoardVisitContext } from './board-visit.ts';
import { Board } from './board.tsx';
import { findSiblingBoards } from './boards.ts';
import { EmptyProject } from './empty-project.tsx';
import { FailedVisitDialog } from './failed-visit-dialog.tsx';
import { ProjectsProvider } from './projects-provider.tsx';
import { findOpenProject, isEmptyProject } from './projects.ts';
import { useOpenBoard } from './use-open-board.ts';

interface ServerPageProps {
  // The boards of all projects.
  readonly boards: readonly PublishedBoard[];
  readonly list: ProjectList;
  readonly openBoard: string;
  readonly watchStories: WatchStories;
}

// The page of a server: the open board, or a project whose boards are gone.
export function ServerPage(props: ServerPageProps): JSX.Element {
  const { list } = props;
  const openProject = findOpenProject(list.projects);

  const { closeFailedVisit, failedVisit, open, visitBoard, visitedBoard } = useOpenBoard(
    { boards: props.boards, name: props.openBoard, watchStories: props.watchStories },
    openProject?.firstBoard,
  );

  const { boards, name: openBoard, watchStories } = open;

  const board = (
    <BoardVisitContext value={{ visitBoard, visitedBoard }}>
      <Board
        boards={findSiblingBoards(boards, openBoard)}
        openBoard={openBoard}
        watchStories={watchStories}
      />

      {failedVisit !== null && (
        <FailedVisitDialog failedVisit={failedVisit} onClose={closeFailedVisit} />
      )}
    </BoardVisitContext>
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
