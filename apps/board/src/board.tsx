import type { JSX } from 'react';

import { SidebarInset } from '@soba/ui/components/ui/sidebar';
import { ReactFlowProvider } from '@xyflow/react';
import { useRef } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import type { BoardOwner } from './board-context.ts';
import type { Canvas } from './canvas.ts';
import type { Screen } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { BoardDialogs } from './board-dialogs.tsx';
import { BoardHeader } from './board-header.tsx';
import { BoardLayout } from './board-layout.tsx';
import { BoardProvider } from './board-provider.tsx';
import { BoardSidebar } from './board-sidebar.tsx';
import { CommentList } from './comment-list.tsx';
import { EmptyBoard } from './empty-board.tsx';
import { FollowLayer } from './follow-layer.tsx';
import { MenuCommands } from './menu-commands.tsx';
import { closeCommentList, useIsCommentListOpen } from './open-comment-list.ts';
import { FLOWS_TITLE, SELECTION_TITLE, toPlaceHref } from './place.ts';
import { StateCanvas } from './state-canvas.tsx';
import { useDraftGuard } from './use-draft-guard.ts';
import { useOpenCanvas } from './use-open-canvas.ts';
import { useStateChanges } from './use-state-changes.ts';
import { useStories } from './use-stories.ts';
import { useView } from './use-view.ts';

interface BoardProps {
  // The boards of the server. A board with no server has none.
  readonly boards: readonly PublishedBoard[];
  readonly openBoard: string | undefined;
  readonly watchStories: WatchStories;
}

function findOwner(
  boards: readonly PublishedBoard[],
  openBoard: string | undefined,
): BoardOwner | null {
  const { owner = null, ownerId = null } = boards.find(({ name }) => name === openBoard) ?? {};

  return owner === null || ownerId === null ? null : { id: ownerId, name: owner };
}

function listHeaderPath(canvas: Canvas, { path }: Screen): Screen['path'] {
  if (canvas.sideBySide === null && canvas.addressSelection.length > 0) {
    return [SELECTION_TITLE];
  }

  return canvas.addressFlow === null ? path : [FLOWS_TITLE, canvas.addressFlow];
}

export function Board({ boards, openBoard, watchStories }: BoardProps): JSX.Element {
  const stories = useStories(watchStories);
  const screens = stories?.screens ?? [];
  const { changeView, resetView, view } = useView();
  const main = useRef<HTMLElement>(null);
  const isCommentListOpen = useIsCommentListOpen();
  const { changes, filter, haveChangesFailed } = useStateChanges(stories, openBoard);
  const { canvas, pickedState, screen } = useOpenCanvas({ changes, stories, view });

  useDraftGuard();

  if (stories === undefined || screen === undefined || canvas === undefined) {
    return <EmptyBoard hasServer={openBoard !== undefined} stories={stories} />;
  }

  return (
    <BoardProvider
      boards={boards}
      changes={changes}
      changeView={changeView}
      filter={filter}
      haveChangesFailed={haveChangesFailed}
      openBoard={openBoard}
      owner={findOwner(boards, openBoard)}
      resetView={resetView}
      view={view}
    >
      <BoardLayout
        onSkip={() => {
          main.current?.focus();
        }}
      >
        <BoardSidebar
          openFlow={canvas.addressFlow}
          isSelectionOpen={canvas.addressSelection.length > 0}
          openScreen={screen}
          pickedState={pickedState}
          stories={stories}
        />

        <SidebarInset className="min-w-0 overflow-clip bg-panel md:rounded-panel! md:shadow-panel!">
          <div className="@container/header shrink-0">
            <BoardHeader
              sideBySide={canvas.sideBySide}
              path={listHeaderPath(canvas, screen)}
              state={pickedState}
              stateHref={
                screens.includes(screen)
                  ? toPlaceHref({
                      flow: canvas.addressFlow,
                      screen: canvas.screen,
                      selection: canvas.addressSelection,
                      sideBySide: null,
                      state: pickedState,
                    })
                  : null
              }
            />
          </div>

          {/* `clip` leaves nothing to scroll, so a focus in a story never moves the canvas. */}
          <div className="flex min-h-0 flex-1">
            <main
              className="@container min-w-0 flex-1 overflow-clip outline-none"
              ref={main}
              tabIndex={-1}
            >
              <ReactFlowProvider key={canvas.name}>
                <StateCanvas canvas={canvas} screens={screens} view={view} />
              </ReactFlowProvider>
            </main>

            {isCommentListOpen && (
              <CommentList canvas={canvas} screens={screens} onClose={closeCommentList} />
            )}
          </div>
        </SidebarInset>

        <FollowLayer />
        <BoardDialogs stories={stories} />
        <MenuCommands />
      </BoardLayout>
    </BoardProvider>
  );
}
