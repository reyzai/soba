import { z } from 'zod';

import type { Identity } from '#server/identity.ts';
import type { Publication } from '#server/publication.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import { listBoardsInUse } from '#server/in-use-mark.ts';
import { findOwnerId } from '#server/live-board.ts';

const PREFIX = 'boards/';

// The Worker holds the whole list in memory. CI deletes the board of a merged branch, and an unused live
// board deletes itself, so a team stays far below this.
const MAX_LISTED_BOARDS = 2000;

// The metadata of an R2 object travels in headers, so a text goes in with its letters encoded.
const ENCODED_TEXT = z.string().transform(decodeURIComponent);

// A board that was published before the list had one of these does not name it.
const METADATA = z.object({
  commit: z.string().optional(),
  owner: ENCODED_TEXT.optional(),
  title: ENCODED_TEXT.optional(),
  version: z.string().optional(),
});

type ListedBoard = Omit<PublishedBoard, 'isInUse'>;

interface BoardPublication extends Publication {
  readonly publisher: Identity;
  readonly version: string;
}

// An empty R2 object per board is the list of boards. Its upload time is the last publish.
export async function addBoardToList(
  stories: R2Bucket,
  boardName: string,
  { commit, publisher, title, version }: BoardPublication,
): Promise<void> {
  const owner =
    publisher.kind === 'person' ? { owner: encodeURIComponent(publisher.person.name) } : {};

  const source = commit === undefined ? {} : { commit };
  const branch = title === undefined ? {} : { title: encodeURIComponent(title) };

  await stories.put(`${PREFIX}${boardName}`, null, {
    customMetadata: { ...owner, ...source, ...branch, version },
  });
}

export async function removeBoardFromList(stories: R2Bucket, boardName: string): Promise<void> {
  await stories.delete(`${PREFIX}${boardName}`);
}

async function listPage(
  stories: R2Bucket,
  limit: number,
  options: R2ListOptions,
): Promise<ListedBoard[]> {
  const page = await stories.list({ ...options, include: ['customMetadata'], prefix: PREFIX });

  const boards = page.objects.map(({ customMetadata, key, uploaded }) => {
    const {
      commit = null,
      owner = null,
      title = null,
      version = null,
    } = METADATA.parse(customMetadata ?? {});

    const name = key.slice(PREFIX.length);

    return {
      commit,
      name,
      owner,
      ownerId: findOwnerId(name),
      publishedAt: uploaded.toISOString(),
      title,
      version,
    };
  });

  if (!page.truncated || boards.length >= limit) {
    return boards.slice(0, limit);
  }

  return [...boards, ...(await listPage(stories, limit - boards.length, { cursor: page.cursor }))];
}

export async function listBoards(stories: R2Bucket): Promise<PublishedBoard[]> {
  const [boards, namesInUse] = await Promise.all([
    listPage(stories, MAX_LISTED_BOARDS, {}),
    listBoardsInUse(stories),
  ]);

  const inUse = new Set(namesInUse);

  return boards.map(({ commit, name, owner, ownerId, publishedAt, title, version }) => ({
    commit,
    isInUse: inUse.has(name),
    name,
    owner,
    ownerId,
    publishedAt,
    title,
    version,
  }));
}
