import { PROJECT_ID, SYMBOL } from '@soba/config';
import { z } from 'zod';

import { BOARD_NAME } from '#server/board-name.ts';
import { toBranchBoard } from '#server/branch-board.ts';

// The part of a text that the board shows, in whole characters.
const SHOWN_NAME = /^.{0,60}/su;

const LONGEST_COMMAND = 200;
const LONGEST_SYMBOL = 100;

// A clone has few remotes, and a repository moves rarely.
export const MAX_REPOSITORIES = 20;

// The controls, the signs that nobody sees, and the ones that turn the direction of a text.
const UNSEEN_SIGN = /[\p{C}\p{Zl}\p{Zp}]/gu;

function toShownText(text: string): string {
  return text.normalize('NFC').replaceAll(/\s+/gu, ' ').replaceAll(UNSEEN_SIGN, '').trim();
}

export function toProjectName(name: string): string {
  return SHOWN_NAME.exec(toShownText(name))?.[0].trimEnd() ?? '';
}

// The SHA-256 of an address of a git repository. It keeps the address out of the storage. It is no secret,
// because everybody can hash the address of a public repository.
export const REPOSITORY = z.string().regex(/^[\da-f]{64}$/u);

// What the board tells a person to run.
const PROJECT_COMMANDS = z.object({ publish: z.string(), texts: z.string() });

type ProjectCommands = z.infer<typeof PROJECT_COMMANDS>;

export const PROJECT_PUBLICATION = z.object({
  commands: PROJECT_COMMANDS,
  defaultBranch: z.string().refine((branch) => BOARD_NAME.safeParse(toBranchBoard(branch)).success),
  id: PROJECT_ID,
  name: z.string(),
  symbol: SYMBOL.max(LONGEST_SYMBOL).optional(),
});

export type ProjectPublication = z.infer<typeof PROJECT_PUBLICATION>;

// What an upload or a deletion says about its sender. A client from before the projects says nothing.
export const PROJECT_CLAIM = z.object({
  project: PROJECT_PUBLICATION.optional(),
  // The first one is the repository itself, and the others are what a clone knows too.
  repositories: z.array(REPOSITORY).max(MAX_REPOSITORIES).default([]),
});

export type ProjectClaim = z.infer<typeof PROJECT_CLAIM>;

export const PROJECT_RECORD = z.object({
  // Null until the default branch gives them. The ones of the server hold until then.
  commands: PROJECT_COMMANDS.nullable(),
  // Null until CI publishes the board of the branch that calls itself the default one. A person cannot set it.
  defaultBranch: z.string().nullable(),
  name: z.string(),
  repositories: z.array(z.string()),
  symbol: z.string().nullable(),
});

export type ProjectRecord = z.infer<typeof PROJECT_RECORD>;

export type ProjectSettings = Omit<ProjectRecord, 'repositories'>;

// A part of a command can do something else than the whole one, so a long one is not cut.
function toShownCommands(commands: ProjectCommands): ProjectCommands | null {
  const shown = { publish: toShownText(commands.publish), texts: toShownText(commands.texts) };

  const canShow = Object.values(shown).every(
    ({ length }) => length > 0 && length <= LONGEST_COMMAND,
  );

  return canShow ? shown : null;
}

export function toProjectSettings({
  commands,
  defaultBranch,
  id,
  name,
  symbol,
}: ProjectPublication): ProjectSettings {
  return {
    commands: toShownCommands(commands),
    defaultBranch,
    name: toProjectName(name) || id,
    symbol: symbol ?? null,
  };
}

// Why the server takes no new project with an ID, or null. It says no more about a project that has the ID.
export const PROJECT_AVAILABILITY = z.object({
  refusal: z.enum(['NO_DEFAULT_PROJECT', 'PROJECT_EXISTS']).nullable(),
});

export type ProjectAvailability = z.infer<typeof PROJECT_AVAILABILITY>;

// A project as the menu shows it.
export const LISTED_PROJECT = z.object({
  // When its last board ended.
  endedAt: z.iso.datetime().nullable(),
  // The board of its default branch, which opens first.
  firstBoard: z.string(),
  // Null for the default project of a server whose settings name no project.
  id: z.string().nullable(),
  // Its boards have names without an ID.
  isDefault: z.boolean(),
  // The threads on all its boards with an unread mention of the person who asks. None is no field.
  mentionCount: z.number().optional(),
  name: z.string(),
  // On all its boards.
  openCommentCount: z.number(),
  publishCommand: z.string(),
  // The last publish. Null when all its boards are gone.
  publishedAt: z.iso.datetime().nullable(),
  symbol: z.string().nullable(),
});

export type ListedProject = z.infer<typeof LISTED_PROJECT>;

export const PROJECT_LIST = z.object({
  projects: z.array(LISTED_PROJECT),
  serverName: z.string(),
});

export type ProjectList = z.infer<typeof PROJECT_LIST>;
