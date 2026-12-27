import { PROJECT_ID, SYMBOL } from '@soba/config';
import { z } from 'zod';

import { BOARD_NAME } from '#server/board-name.ts';
import { toBranchBoard } from '#server/branch-board.ts';

// The part of a text that the board shows, in whole characters.
const SHOWN_NAME = /^.{0,60}/su;
const SHOWN_COMMAND = /^.{0,200}/su;

const LONGEST_SYMBOL = 100;

// A clone has few remotes, and a repository moves rarely.
export const MAX_REPOSITORIES = 20;

// The controls, the signs that nobody sees, and the ones that turn the direction of a text.
const UNSEEN_SIGN = /[\p{C}\p{Zl}\p{Zp}]/gu;

function toShownText(text: string, shownPart: RegExp): string {
  const shownText = text.normalize('NFC').replaceAll(/\s+/gu, ' ').replaceAll(UNSEEN_SIGN, '');

  return shownPart.exec(shownText.trim())?.[0].trimEnd() ?? '';
}

export function toProjectName(name: string): string {
  return toShownText(name, SHOWN_NAME);
}

// The SHA-256 of an address of a git repository. It keeps the address out of the storage. It is no secret,
// because everybody can hash the address of a public repository.
export const REPOSITORY = z.string().regex(/^[\da-f]{64}$/u);

export const PROJECT_PUBLICATION = z.object({
  defaultBranch: z.string().refine((branch) => BOARD_NAME.safeParse(toBranchBoard(branch)).success),
  id: PROJECT_ID,
  name: z.string(),
  // What a person runs to publish a board of the project.
  publishCommand: z.string(),
  symbol: SYMBOL.max(LONGEST_SYMBOL).optional(),
});

export type ProjectPublication = z.infer<typeof PROJECT_PUBLICATION>;

// What an upload says about its sender. A client from before the projects says nothing.
export const PROJECT_CLAIM = z.object({
  project: PROJECT_PUBLICATION.optional(),
  // The first one is the repository itself, and the others are what a clone knows too.
  repositories: z.array(REPOSITORY).max(MAX_REPOSITORIES).default([]),
});

export type ProjectClaim = z.infer<typeof PROJECT_CLAIM>;

export const PROJECT_RECORD = z.object({
  defaultBranch: z.string(),
  name: z.string(),
  publishCommand: z.string(),
  repositories: z.array(z.string()),
  symbol: z.string().nullable(),
});

export type ProjectRecord = z.infer<typeof PROJECT_RECORD>;

export function toProjectRecord(
  { defaultBranch, id, name, publishCommand, symbol }: ProjectPublication,
  repositories: readonly string[],
): ProjectRecord {
  return {
    defaultBranch,
    name: toProjectName(name) || id,
    publishCommand: toShownText(publishCommand, SHOWN_COMMAND),
    repositories: [...repositories],
    symbol: symbol ?? null,
  };
}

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
  name: z.string(),
  // On all its boards.
  openCommentCount: z.number(),
  publishCommand: z.string(),
  // The last publish. Null when all its boards are gone.
  publishedAt: z.iso.datetime().nullable(),
  symbol: z.string().nullable(),
});

export type ListedProject = z.infer<typeof LISTED_PROJECT>;
