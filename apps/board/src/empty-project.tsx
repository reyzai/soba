import type { JSX } from 'react';

import { Breadcrumb, BreadcrumbList } from '@soba/ui/components/ui/breadcrumb';
import { CodeBlock, CodeBlockActions, CodeBlockContent } from '@soba/ui/components/ui/code-block';
import { CopyButton } from '@soba/ui/components/ui/copy-button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@soba/ui/components/ui/empty';
import { Sidebar, SidebarHeader, SidebarInset } from '@soba/ui/components/ui/sidebar';
import { useRef } from 'react';

import type { PublishedBoard } from '#server/published-board.ts';

import { BoardLayout } from './board-layout.tsx';
import { BoardProvider } from './board-provider.tsx';
import { EmptyProjectFoot } from './empty-project-foot.tsx';
import { isDesktopApp } from './is-desktop-app.ts';
import { MenuCommands } from './menu-commands.tsx';
import { ProjectPathItem } from './project-path-item.tsx';
import { ProjectSwitch } from './project-switch.tsx';
import { useProjects } from './projects-context.ts';
import { PublishTime } from './publish-time.tsx';
import { RemoveProjectDialog } from './remove-project-dialog.tsx';
import { SettingsDialog } from './settings-dialog.tsx';
import { SidebarToggle } from './sidebar-toggle.tsx';
import { SignOutDialog } from './sign-out-dialog.tsx';
import { useView } from './use-view.ts';

const NO_BOARDS: readonly PublishedBoard[] = [];

interface EmptyProjectProps {
  readonly endedAt: string;
}

// A project whose boards are gone. The sidebar stays, because the way to the other projects is there.
export function EmptyProject({ endedAt }: EmptyProjectProps): JSX.Element | null {
  const context = useProjects();
  const { changeView, resetView, view } = useView();
  const main = useRef<HTMLElement>(null);

  if (context === null) {
    return null;
  }

  const { openProject, serverName } = context;
  const command = `${openProject.publishCommand} --server ${location.origin}`;

  return (
    <BoardProvider
      boards={NO_BOARDS}
      changes={null}
      haveChangesFailed={false}
      openBoard={openProject.firstBoard}
      owner={null}
      changeView={changeView}
      resetView={resetView}
      view={view}
    >
      <BoardLayout
        onSkip={() => {
          main.current?.focus();
        }}
      >
        <Sidebar className="p-0" mobileLabel="Projects" variant="inset">
          <SidebarHeader
            className="px-2.5 pt-2 pb-2.5 desktop-app:pt-0"
            data-tauri-drag-region="deep"
          >
            <div className="hidden h-titlebar-row shrink-0 desktop-app:block" />
            <ProjectSwitch place="sidebar" />
          </SidebarHeader>

          <EmptyProjectFoot />
        </Sidebar>

        <SidebarInset className="min-w-0 overflow-clip bg-panel md:rounded-panel! md:shadow-panel!">
          <header
            className="@container/header flex min-h-12 items-center gap-2 px-4 py-2 desktop-app:min-h-panel-row desktop-app:py-1"
            data-panel-align="end"
            data-tauri-drag-region="deep"
          >
            {!isDesktopApp() && <SidebarToggle />}

            <Breadcrumb aria-label="Breadcrumb" data-panel-align="start">
              <BreadcrumbList>
                <ProjectPathItem />
              </BreadcrumbList>
            </Breadcrumb>
          </header>

          <main className="flex flex-1 overflow-y-auto pb-12 outline-none" ref={main} tabIndex={-1}>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>
                  <h1>No boards left</h1>
                </EmptyTitle>

                <EmptyDescription>
                  The last board of <bdi>{openProject.name}</bdi> ended{' '}
                  <PublishTime time={endedAt} />. To publish a new one, run this in its folder:
                </EmptyDescription>
              </EmptyHeader>

              <EmptyContent className="max-w-xl">
                <CodeBlock>
                  <CodeBlockContent>{command}</CodeBlockContent>

                  <CodeBlockActions>
                    <CopyButton
                      copiedLabel="Copied"
                      label="Copy the command"
                      size="icon-sm"
                      value={command}
                    />
                  </CodeBlockActions>
                </CodeBlock>
              </EmptyContent>

              <EmptyContent>
                <RemoveProjectDialog project={openProject} serverName={serverName} />
              </EmptyContent>
            </Empty>
          </main>
        </SidebarInset>

        <SettingsDialog />
        <SignOutDialog />
        <MenuCommands />
      </BoardLayout>
    </BoardProvider>
  );
}
