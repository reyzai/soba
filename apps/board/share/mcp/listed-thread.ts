import { z } from 'zod';

import type { Author, Comment, Thread } from '#server/thread.ts';

import { toBoardAddress } from '#share/board-address.ts';
import { toStateHref } from '#src/place-href.ts';
import { readJson } from '#src/read-json.ts';

import type { TeamBoard } from './team-server.ts';

import { takeFirstItems } from './tool-answer.ts';

// The board of a person writes both texts, so each part can be missing or have another form.
const PLACE = z.object({
  screen: z.string(),
  state: z.string(),
  view: z
    .object({ locale: z.string(), theme: z.string(), viewport: z.string() })
    .nullish()
    .or(z.unknown().transform(() => null)),
});

const ANCHOR = z.object({ element: z.object({ selector: z.string() }).nullable() });

export type ThreadPlace = z.infer<typeof PLACE>;

interface ListedComment {
  readonly author: string;
  readonly createdAt: string;
  readonly isAgent: boolean;
  readonly isYou: boolean;
  readonly text: string;
}

export interface ListedThread {
  readonly comments: readonly ListedComment[];
  // The selector of the element that the thread stands at.
  readonly element: string | null;
  readonly id: number;
  readonly link: string;
  // The comments between the first one and the others, when all are too long for one answer.
  readonly omittedCommentCount: number;
  readonly page: string | null;
  readonly state: string | null;
  readonly status: Thread['status'];
  readonly view: NonNullable<ThreadPlace['view']> | null;
}

export function readThreadPlace({ place }: Thread): ThreadPlace | null {
  return readJson(PLACE, place);
}

export function toThreadLink({ address, name }: TeamBoard, thread: Thread): string {
  const place = readThreadPlace(thread);
  const hash = place === null ? '' : toStateHref(place.screen, place.state);

  return `${toBoardAddress(address, name)}${hash}`;
}

function describeAuthor(
  author: Author,
  { personId }: TeamBoard,
): Pick<ListedComment, 'author' | 'isAgent' | 'isYou'> {
  return author.kind === 'ci'
    ? { author: 'CI', isAgent: true, isYou: false }
    : { author: author.name, isAgent: author.isAgent, isYou: author.id === personId };
}

export function toListedComment(
  { author, createdAt, text }: Comment,
  board: TeamBoard,
): ListedComment {
  return { ...describeAuthor(author, board), createdAt, text };
}

// The first comment and the newest ones, as many as fit.
function pickComments(comments: readonly ListedComment[]): readonly ListedComment[] {
  const newestFirst = [...comments.slice(0, 1), ...comments.slice(1).toReversed()];
  const [first, ...newest] = takeFirstItems(newestFirst, comments.length);

  return first === undefined ? [] : [first, ...newest.toReversed()];
}

export function toListedThread(thread: Thread, board: TeamBoard): ListedThread {
  const place = readThreadPlace(thread);
  const anchor = thread.anchor === null ? null : readJson(ANCHOR, thread.anchor);
  const comments = pickComments(thread.comments.map((comment) => toListedComment(comment, board)));

  return {
    comments,
    element: anchor?.element?.selector ?? null,
    id: thread.id,
    link: toThreadLink(board, thread),
    omittedCommentCount: thread.comments.length - comments.length,
    page: place?.screen ?? null,
    state: place?.state ?? null,
    status: thread.status,
    view: place?.view ?? null,
  };
}
