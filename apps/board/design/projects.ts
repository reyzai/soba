import type { ListedProject } from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';

const PUBLISHED_AT = '2026-12-28T16:20:00.000Z';

const PROJECT: ListedProject = {
  endedAt: null,
  firstBoard: 'branch:main',
  id: 'dormer',
  isDefault: true,
  name: 'Dormer',
  openCommentCount: 3,
  publishCommand: 'npx @reyzai/soba share',
  publishedAt: PUBLISHED_AT,
  symbol: 'tram',
};

// Invented projects of an invented team.
export const PROJECTS: readonly ListedProject[] = [
  PROJECT,
  {
    ...PROJECT,
    firstBoard: 'web-shop:branch:main',
    id: 'web-shop',
    isDefault: false,
    mentionCount: 1,
    name: 'Web shop',
    openCommentCount: 11,
    symbol: 'cart',
  },
  {
    ...PROJECT,
    firstBoard: 'courier-app:branch:main',
    id: 'courier-app',
    isDefault: false,
    name: 'Courier app',
    openCommentCount: 0,
    symbol: 'bicycle',
  },
];

export const BOARDS: readonly PublishedBoard[] = [
  {
    commit: null,
    isInUse: true,
    name: 'branch:main',
    owner: null,
    ownerId: null,
    publishedAt: PUBLISHED_AT,
    title: null,
    version: null,
  },
];
