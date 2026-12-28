import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  Item,
  ItemContent,
  ItemDescription,
  ItemMedia,
  ItemTitle,
} from '@soba/ui/components/ui/item';
import { useMemo } from 'react';

import type { BoardThread } from './board-thread.ts';

import { AuthorAvatar } from './author-avatar.tsx';
import { describeReplies, readAuthorName } from './board-thread.ts';
import { CommentTime } from './comment-time.tsx';
import { openPin, toPinName, useOpenComment } from './open-comment.ts';
import { toPlaceHref, visitPlace } from './place.ts';

interface ThreadItemProps {
  // The flow that the press stays in. Null for the screen of the thread.
  readonly flow: string | null;
  // The board still has the state of the thread.
  readonly hasPage: boolean;
  readonly thread: BoardThread;
}

// A press goes to the state and opens the thread there.
export function ThreadItem({ flow, hasPage, thread }: ThreadItemProps): JSX.Element {
  const { comments, id, place, status } = thread;
  const [first, ...replies] = comments;
  const replyCount = replies.length;
  const name = toPinName(id);
  const isOpen = useOpenComment((comment) => comment.openPinName === name);

  // The button holds the row's content, because its own content wins over the item's.
  const button = useMemo(
    () => (
      <button
        type="button"
        onClick={() => {
          if (hasPage && place !== null) {
            visitPlace(toPlaceHref({ ...place, flow, sideBySide: null }));
          }

          openPin(name);
        }}
      >
        {first && (
          <>
            <ItemMedia>
              <AuthorAvatar author={first.author} />
            </ItemMedia>

            <ItemContent className="min-w-0">
              <ItemTitle className="w-full">
                <span className="truncate">{readAuthorName(first.author)}</span>
                <CommentTime editedAt={null} time={first.createdAt} />

                {status === 'resolved' && (
                  <span className="ml-auto flex text-muted-foreground">
                    <BoardIcon symbol="checkmark.circle" />
                    <span className="sr-only">Resolved</span>
                  </span>
                )}
              </ItemTitle>

              {/* The balance of a longer text leaves half of each line empty. */}
              <ItemDescription className="text-wrap text-foreground">{first.text}</ItemDescription>

              <ItemDescription className="line-clamp-1">
                {place === null ? 'Unknown page' : `${place.screen} / ${place.state}`}
              </ItemDescription>

              {replyCount > 0 && <ItemDescription>{describeReplies(replyCount)}</ItemDescription>}
            </ItemContent>
          </>
        )}
      </button>
    ),
    [first, flow, hasPage, name, place, replyCount, status],
  );

  return (
    <li>
      <Item
        aria-current={isOpen ? 'true' : undefined}
        className="text-left aria-current:bg-accent"
        render={button}
        size="xs"
      />
    </li>
  );
}
