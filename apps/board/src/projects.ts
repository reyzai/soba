import type { ListedProject, ProjectList } from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import { toBranchBoard } from '#server/branch-board.ts';
import { findProjectId } from '#server/project-board.ts';
import { PROJECT_LIST } from '#server/project.ts';

import type { RequestFailure } from './board-requests.ts';

import { NO_ANSWER, sendBoardRequest } from './board-requests.ts';
import { findBoardToOpen, readBoardInAddress, toBoardSearch } from './boards.ts';
import { config } from './config.ts';
import { readProjectVisit } from './project-visits.ts';

const PROJECT_KEY = 'project';

const REMOVAL_ERRORS = new Map([
  [NO_ANSWER, 'The server did not answer. Try again.'],
  ['PROJECT_HAS_BOARDS', 'Somebody published a board of it meanwhile. Load the page again.'],
  ['UNKNOWN_PROJECT', 'Somebody removed it already. Load the page again.'],
]);

// From A to Z. A server that fails gives no list, and the board then shows no projects.
export async function readProjects(): Promise<ProjectList | null> {
  try {
    const response = await fetch('/api/projects');

    if (!response.ok) {
      return null;
    }

    const { projects, serverName } = PROJECT_LIST.parse(await response.json());

    return {
      projects: projects.toSorted((one, other) => one.name.localeCompare(other.name)),
      serverName,
    };
  } catch {
    return null;
  }
}

// The project of the board in the address, or the one that the address names. Else the default one, whose boards
// have the address of the server alone, or the first one that has a board.
export function findOpenProject(projects: readonly ListedProject[]): ListedProject | undefined {
  const board = readBoardInAddress();

  if (board !== null) {
    const id = findProjectId(board);

    return projects.find((project) => (id === null ? project.isDefault : project.id === id));
  }

  const id = new URLSearchParams(location.search).get(PROJECT_KEY);

  return (
    projects.find((project) => id !== null && project.id === id) ??
    projects.find(({ isDefault }) => isDefault) ??
    projects.find(({ publishedAt }) => publishedAt !== null)
  );
}

// The ID in the name of the board in the address. Null for the default project, whose boards have none.
export function readProjectInAddress(): string | null {
  return findProjectId(readBoardInAddress() ?? '');
}

// Whether a project shows that its boards are gone. The only project of a server waits for its next board.
export function isEmptyProject(
  { publishedAt }: ListedProject,
  projects: readonly ListedProject[],
): boolean {
  return publishedAt === null && projects.length > 1 && readBoardInAddress() === null;
}

interface OpenBoard {
  readonly boards: readonly PublishedBoard[];
  readonly openBoard: string;
  readonly projects: readonly ListedProject[];
}

// Without a board in the address, the page has the settings of the first board of the default project. Another board
// opens at its own address, or nothing when the page is right.
export function findBoardAddress({ boards, openBoard, projects }: OpenBoard): string | null {
  const defaultProject = projects.find(({ isDefault }) => isDefault);
  const pageBoard = defaultProject?.firstBoard ?? toBranchBoard(config.defaultBranch);
  const isListed = boards.some(({ name }) => name === openBoard);

  return readBoardInAddress() === null && isListed && openBoard !== pageBoard
    ? `${location.pathname}${toBoardSearch(openBoard)}${location.hash}`
    : null;
}

// The address of a project alone, which opens its first board. The default one has the address of the server.
export function toProjectHref(id: string | null): string {
  const search = id === null ? '' : `?${new URLSearchParams({ [PROJECT_KEY]: id }).toString()}`;

  return `${location.pathname}${search}`;
}

// Where the person was in the project before, or its first board.
export function toProjectAddress(
  { firstBoard, id }: ListedProject,
  boards: readonly PublishedBoard[],
): string {
  const visit = readProjectVisit(id ?? '');
  const board = findBoardToOpen(boards, firstBoard);

  if (visit !== undefined && boards.some(({ name }) => name === visit.board)) {
    return `${location.pathname}${toBoardSearch(visit.board)}${visit.place}`;
  }

  return board === undefined ? toProjectHref(id) : `${location.pathname}${toBoardSearch(board)}`;
}

export async function removeProject(id: string): Promise<RequestFailure | null> {
  const answer = await sendBoardRequest({
    answer: PROJECT_LIST,
    errorTexts: REMOVAL_ERRORS,
    method: 'DELETE',
    path: `/api/projects/${id}`,
  });

  return 'error' in answer ? answer : null;
}
