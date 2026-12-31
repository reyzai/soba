import type { JWTPayload } from 'jose';

import { z } from 'zod';

import type { ListedProject, ProjectClaim, ProjectPublication } from '#server/project.ts';

import { findProjectId, toProjectBoard } from '#server/project-board.ts';
import { LISTED_PROJECT } from '#server/project.ts';

import type { Files } from './upload.ts';

import { BOB, CI } from './access-token.ts';
import { requireOk, toBoardPath, toHash, uploadFile } from './upload.ts';
import { BOARD_ORIGIN, send } from './worker-request.ts';

const COMMANDS = {
  publish: 'npx -y @reyzai/soba@latest share',
  texts: 'npx -y @reyzai/soba@latest texts',
};

const PROJECT = z.strictObject(LISTED_PROJECT.shape);
const SERVICE_UNAVAILABLE = 503;

const PROJECTS = z.strictObject({ projects: z.array(PROJECT), serverName: z.literal('Acme') });

const BOARD = z.object({ name: z.string(), version: z.string() });
const BOARDS = z.object({ boards: z.array(BOARD) });

const CREATED_VERSION = z.object({ id: z.string() });

interface ProjectBoard {
  // What somebody else does while the files are there, and nobody published them yet.
  readonly runBeforePublish?: () => Promise<void>;
  readonly board?: string;
  readonly claims?: JWTPayload;
  readonly files?: Files;
  readonly project: ProjectPublication;
  // The repository of the sender, and its other addresses.
  readonly repositories?: readonly string[];
}

export function toProject(
  id: string,
  settings: Partial<ProjectPublication> = {},
): ProjectPublication {
  return { commands: COMMANDS, defaultBranch: 'main', id, name: id, ...settings };
}

// Each project has a repository of its own, when a test names none.
function toRequest({ project, repositories = [toHash(project.id)] }: ProjectBoard): ProjectClaim {
  return { project, repositories: [...repositories] };
}

export async function requestProjectVersion(options: ProjectBoard): Promise<Response> {
  const { claims = CI, files = {}, project } = options;
  const { board = toProjectBoard(project.id, 'branch:main') } = options;
  const hashes = Object.entries(files).map(([path, text]) => [path, toHash(text)] as const);

  return send(claims, `${toBoardPath(board)}/versions`, {
    body: JSON.stringify({ ...toRequest(options), files: Object.fromEntries(hashes) }),
    method: 'POST',
  });
}

// The clean-up of a deleted board interrupts an upload. The client then sends the file again.
async function sendFile(claims: JWTPayload, board: string, text: string): Promise<Response> {
  const response = await uploadFile(claims, board, text);

  return response.status === SERVICE_UNAVAILABLE ? sendFile(claims, board, text) : response;
}

// What the upload client does for a project. It answers the last request.
export async function publishToProject(options: ProjectBoard): Promise<Response> {
  const { claims = CI, files = {}, project } = options;
  const { board = toProjectBoard(project.id, 'branch:main') } = options;
  const created = await requestProjectVersion(options);

  if (!created.ok) {
    return created;
  }

  const { id } = CREATED_VERSION.parse(await created.json());

  await Promise.all(
    Object.values(files).map(async (text) => requireOk(await sendFile(claims, board, text))),
  );

  await options.runBeforePublish?.();

  return send(claims, `${toBoardPath(board)}/versions/${id}/publish`, {
    body: JSON.stringify(toRequest(options)),
    method: 'POST',
  });
}

// What the command does for the end of a branch.
export async function deleteProjectBoard(options: ProjectBoard): Promise<Response> {
  const { claims = CI, project } = options;
  const { board = toProjectBoard(project.id, 'branch:main') } = options;

  return send(claims, toBoardPath(board), {
    body: JSON.stringify(toRequest(options)),
    method: 'DELETE',
  });
}

// Publishes a page to a board of a project, and answers its version.
export async function publishPage(board: string, page: string): Promise<string> {
  const project = toProject(findProjectId(board) ?? '');
  const files = { 'web/iframe.html': page };

  await requireOk(await publishToProject({ board, files, project }));

  const response = await send(BOB, '/api/boards');
  const { boards } = BOARDS.parse(await response.json());

  return boards.find(({ name }) => name === board)?.version ?? '';
}

export async function listProjects(): Promise<readonly ListedProject[]> {
  const response = await send(BOB, '/api/projects');

  return PROJECTS.parse(await response.json()).projects;
}

export async function findProject(id: string): Promise<ListedProject | undefined> {
  const projects = await listProjects();

  return projects.find((project) => project.id === id);
}

export async function removeProject(id: string, claims: JWTPayload = BOB): Promise<Response> {
  return send(claims, `/api/projects/${id}`, {
    headers: { origin: BOARD_ORIGIN, 'sec-fetch-site': 'same-origin' },
    method: 'DELETE',
  });
}
