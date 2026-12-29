import type { Anchor, Point, Size } from '@soba/bridge';

import { ANCHOR } from '@soba/bridge';
import { z } from 'zod';

import type { Author, Thread } from '#server/thread.ts';

import { findPersonMentions } from '#server/mention.ts';
import { MAX_ANCHOR_LENGTH } from '#server/thread.ts';

import type { SideBySide, View } from './view.ts';

import { readJson } from './read-json.ts';
import { hasSamePart, VIEW } from './view.ts';

const THREAD_PLACE = z.object({
  screen: z.string(),
  state: z.string(),
  // The view in which the comment was written. An older board can name a view that is no more.
  view: VIEW.nullable().or(z.unknown().transform(() => null)),
});

export type ThreadPlace = z.infer<typeof THREAD_PLACE>;

export type PageName = Pick<ThreadPlace, 'screen' | 'state'>;

export function writeThreadPlace({ view, ...page }: ThreadPlace): string {
  return JSON.stringify({ ...page, view: view && z.encode(VIEW, view) });
}

// Whether a comment is on the page of this state.
export function isOnPage(place: ThreadPlace | null, { screen, state }: PageName): boolean {
  return place?.screen === screen && place.state === state;
}

// Side by side, a comment is only on the page with its own theme, language or size.
export function isOnCard(
  place: ThreadPlace | null,
  card: PageName & { readonly view: View },
  sideBySide: SideBySide | null,
): boolean {
  if (!isOnPage(place, card)) {
    return false;
  }

  if (sideBySide === null || sideBySide === 'version') {
    return true;
  }

  const writtenIn = place?.view ?? null;

  return writtenIn !== null && hasSamePart(writtenIn, card.view, sideBySide);
}

const THREAD_ANCHOR = z.object({
  element: ANCHOR.nullable(),
  // The size of the page when the comment was written, in the same pixels as the point.
  page: z.object({ height: z.number().positive(), width: z.number().positive() }),
});

type ThreadAnchor = z.infer<typeof THREAD_ANCHOR>;

export interface BoardThread extends Omit<Thread, 'anchor' | 'place'> {
  readonly anchor: ThreadAnchor | null;
  readonly place: ThreadPlace | null;
}

export function toBoardThread({ anchor, place, ...thread }: Thread): BoardThread {
  return {
    ...thread,
    anchor: anchor === null ? null : readJson(THREAD_ANCHOR, anchor),
    place: readJson(THREAD_PLACE, place),
  };
}

export function writeThreadAnchor(element: Anchor | null, page: Size): string {
  const text = JSON.stringify({ element, page } satisfies ThreadAnchor);

  return text.length > MAX_ANCHOR_LENGTH ? writeThreadAnchor(null, page) : text;
}

export function readAuthorName(author: Author): string {
  return author.kind === 'ci' ? 'CI' : author.name;
}

export function describeReplies(count: number): string {
  return count === 1 ? '1 reply' : `${count} replies`;
}

// Why a thread waits for the person.
export function describeUnread({ comments }: BoardThread, myId: string | undefined): string {
  const { author, mentions = [] } = comments.at(-1) ?? {};

  if (author?.kind === 'person' && author.id === myId && author.agentName !== undefined) {
    return `${author.agentName} answered`;
  }

  if (findPersonMentions(mentions).some(({ id }) => id === myId)) {
    return 'Mentions you';
  }

  return comments.length > 1 ? 'New reply' : 'New comment';
}

interface PinPosition {
  readonly left: string;
  readonly top: string;
}

const PERCENT = 100;

function toOffset(value: number, length: number): string {
  return `clamp(0%, ${(value / length) * PERCENT}%, 100%)`;
}

// The place of a pin whose element is not there: the same part of the page as when it was written.
export function toLastPosition({ x, y }: Point, page: Size | undefined): PinPosition {
  return page === undefined
    ? { left: `${x}px`, top: `${y}px` }
    : { left: toOffset(x, page.width), top: toOffset(y, page.height) };
}
