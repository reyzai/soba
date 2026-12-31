import { render, screen } from '@testing-library/react';
import { http, HttpResponse } from 'msw';

import type { ListedProject } from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';
import type { Stories } from '#src/screens.ts';
import type { WatchStories } from '#src/use-stories.ts';

import { findOpenBoard } from '#src/boards.ts';
import { findOpenProject } from '#src/projects.ts';
import { ServerPage } from '#src/server-page.tsx';

import { BOARD, openRoom, server } from './board-server.ts';
import { user } from './commands.ts';
import { toBoard, toScreen } from './render-board.tsx';

const PUBLISHED_AT = '2026-12-28T11:55:00.000Z';

export function toProject(id: string, project: Partial<ListedProject> = {}): ListedProject {
  return {
    endedAt: null,
    firstBoard: `${id}:branch:main`,
    id,
    isDefault: false,
    name: id,
    openCommentCount: 0,
    publishCommand: 'npx -y @reyzai/soba@latest share',
    publishedAt: PUBLISHED_AT,
    symbol: null,
    ...project,
  };
}

export const SHOP = toProject('shop', { firstBoard: BOARD, isDefault: true, name: 'Shop' });

const STORIES: Stories = {
  flows: [],
  haveFlowsFailed: false,
  problem: null,
  screens: [toScreen(0)],
  version: { board: BOARD, version: 'one' },
};

export function watchStories(onRead: Parameters<WatchStories>[0]): ReturnType<WatchStories> {
  onRead(Promise.resolve(STORIES));

  return () => undefined;
}

export function serveProjects(
  projects: readonly ListedProject[],
  boards: readonly PublishedBoard[],
  serverName = 'Acme',
): void {
  server.use(
    http.get('/api/boards', () => HttpResponse.json({ boards })),
    http.get('/api/projects', () => HttpResponse.json({ projects, serverName })),
  );
}

// Opens the page of the address, as the entry point does.
export async function openPage(
  projects: readonly ListedProject[],
  boards = projects.flatMap(({ firstBoard, publishedAt }) =>
    publishedAt === null ? [] : [toBoard(firstBoard)],
  ),
): Promise<void> {
  serveProjects(projects, boards);
  await openRoom();

  render(
    <ServerPage
      boards={boards}
      list={{ projects: [...projects], serverName: 'Acme' }}
      openBoard={findOpenBoard(boards, findOpenProject(projects)?.firstBoard)}
      watchStories={watchStories}
    />,
  );
}

export async function openMenu(name: string): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name }));

  return screen.findByRole('dialog', { name: 'Projects' });
}
