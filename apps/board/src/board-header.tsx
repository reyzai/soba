import type { JSX } from 'react';

import {
  Breadcrumb,
  BreadcrumbItem,
  BreadcrumbLink,
  BreadcrumbList,
  BreadcrumbPage,
  BreadcrumbSeparator,
} from '@soba/ui/components/ui/breadcrumb';
import { cn } from '@soba/ui/lib/utils';
import { Fragment } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import type { Screen } from './screens.ts';
import type { SideBySide } from './view.ts';

import { useBoard } from './board-context.ts';
import { BoardSwitch } from './board-switch.tsx';
import { CommentToggle } from './comment-toggle.tsx';
import { isDesktopApp } from './is-desktop-app.ts';
import { PeopleFaces } from './people-faces.tsx';
import { ProjectPathItem } from './project-path-item.tsx';
import { SideBySideExit } from './side-by-side-exit.tsx';
import { SidebarToggle } from './sidebar-toggle.tsx';
import { ViewControls } from './view-controls.tsx';

interface BoardHeaderProps {
  readonly boards: readonly PublishedBoard[];
  // Set while one state stands side by side.
  readonly sideBySide: SideBySide | null;
  readonly path: Screen['path'];
  readonly state: string | null;
  // The state on the canvas that it came from. Null when the board has its screen only as it was before.
  readonly stateHref: string | null;
}

export function BoardHeader(props: BoardHeaderProps): JSX.Element {
  const { boards, sideBySide, path, state, stateHref } = props;
  const { name: board } = useBoard();
  const isSideBySide = sideBySide !== null && state !== null;

  return (
    <header
      className={cn(
        'flex min-h-12 flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-2 anchor-header @3xl/header:flex-nowrap',
        'desktop-app:min-h-panel-row desktop-app:py-1 desktop-app:select-none',
      )}
      data-panel-align="end"
      data-tauri-drag-region="deep"
    >
      <div className="flex min-w-0 flex-auto items-center gap-2" data-panel-align="start">
        {!isDesktopApp() && (
          <div className="-ml-1.5 flex">
            <SidebarToggle />
          </div>
        )}

        {isSideBySide && stateHref !== null && <SideBySideExit href={stateHref} />}

        <Breadcrumb aria-label="Breadcrumb" className="min-w-0">
          <BreadcrumbList className="font-medium @3xl/header:flex-nowrap">
            <ProjectPathItem />

            {board !== undefined && boards.length > 1 && (
              <>
                <BreadcrumbItem className="min-w-0">
                  <BoardSwitch boards={boards} openBoard={board} />
                </BreadcrumbItem>

                <BreadcrumbSeparator>/</BreadcrumbSeparator>
              </>
            )}

            {/* A narrow panel has room for the board and the page only. The sidebar shows the folders. */}
            {path.slice(0, -1).map((name) => (
              <Fragment key={name}>
                <BreadcrumbItem className="@max-4xl/header:hidden">{name}</BreadcrumbItem>
                <BreadcrumbSeparator className="@max-4xl/header:hidden">/</BreadcrumbSeparator>
              </Fragment>
            ))}

            {isSideBySide && (
              <>
                <BreadcrumbItem>
                  {stateHref === null ? (
                    path.at(-1)
                  ) : (
                    <BreadcrumbLink href={stateHref}>{path.at(-1)}</BreadcrumbLink>
                  )}
                </BreadcrumbItem>

                <BreadcrumbSeparator>/</BreadcrumbSeparator>
              </>
            )}

            {/* In a narrow header it gives its room away before the board does, down to 4 rem. */}
            <BreadcrumbItem className="min-w-0 @max-4xl/header:min-w-16 @max-4xl/header:shrink-100">
              <h1 className="truncate">
                <BreadcrumbPage className="font-medium">
                  {isSideBySide ? state : path.at(-1)}
                </BreadcrumbPage>
              </h1>
            </BreadcrumbItem>
          </BreadcrumbList>
        </Breadcrumb>
      </div>

      <ViewControls sideBySide={sideBySide} />
      {board !== undefined && <CommentToggle />}
      <PeopleFaces />
    </header>
  );
}
