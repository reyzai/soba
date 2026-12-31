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

import type { Comment } from '#server/thread.ts';

import type { BoardThread } from './board-thread.ts';
import type { Place } from './place.ts';

import { findMarkedRun, useThreadRuns } from './agent-runs.ts';
import { AuthorAvatar } from './author-avatar.tsx';
import { describeReplies, describeUnread, readAuthorName } from './board-thread.ts';
import { CommentText } from './comment-text.tsx';
import { CommentTime } from './comment-time.tsx';
import { openPin, toPinName, useOpenComment } from './open-comment.ts';
import { toPlaceHref, visitPlace } from './place.ts';
import { RunIcon } from './run-icon.tsx';
import { useUnreadThreadIds } from './threads.ts';
import { useMyPersonId } from './use-my-person-id.ts';

interface ThreadItemProps {
  // The flow or the selection that the press stays in. Neither for the screen of the thread.
  readonly canvasPlace: Pick<Place, 'flow' | 'selection'>;
  // The board still has the state of the thread.
  readonly hasPage: boolean;
  // The comment that stands for the thread.
  readonly shownComment: Comment | undefined;
  readonly thread: BoardThread;
}

// A press goes to the state and opens the thread there.
export function ThreadItem(props: ThreadItemProps): JSX.Element {
  const { canvasPlace, hasPage, shownComment, thread } = props;
  const { comments, id, place, status } = thread;
  const replyCount = comments.length - 1;
  const name = toPinName(id);
  const isOpen = useOpenComment((comment) => comment.openPinName === name);

  const myId = useMyPersonId();
  const { icon: runIcon, title: runTitle } = findMarkedRun(useThreadRuns(thread)) ?? {};
  const isUnread = useUnreadThreadIds().has(id);
  const mark = describeUnread(thread, myId);

  // The button holds the row's content, because its own content wins over the item's.
  const button = useMemo(
    () => (
      <button
        type="button"
        onClick={() => {
          if (hasPage && place !== null) {
            visitPlace(toPlaceHref({ ...place, ...canvasPlace, sideBySide: null }));
          }

          openPin(name);
        }}
      >
        {shownComment && (
          <>
            <ItemMedia>
              <AuthorAvatar author={shownComment.author} />
            </ItemMedia>

            <ItemContent className="min-w-0">
              <ItemTitle className="w-full">
                <span className="truncate">{readAuthorName(shownComment.author)}</span>
                <CommentTime editedAt={null} time={shownComment.createdAt} />

                {status === 'resolved' && (
                  <span className="ml-auto flex text-muted-foreground">
                    <BoardIcon symbol="checkmark.circle" />
                    <span className="sr-only">Resolved</span>
                  </span>
                )}

                {isUnread && (
                  <span className="ml-auto flex size-2 shrink-0 rounded-full bg-primary">
                    <span className="sr-only">{mark}</span>
                  </span>
                )}
              </ItemTitle>

              {/* The balance of a longer text leaves half of each line empty. */}
              <ItemDescription className="text-wrap text-foreground">
                <CommentText mentions={shownComment.mentions ?? []} text={shownComment.text} />
              </ItemDescription>

              <ItemDescription className="line-clamp-1">
                {place === null ? 'Unknown page' : `${place.screen} / ${place.state}`}
              </ItemDescription>

              {runIcon !== undefined && (
                <ItemDescription className="flex items-center gap-1.5">
                  <RunIcon className="size-3" icon={runIcon} />
                  <span className="min-w-0 truncate">{runTitle}</span>
                </ItemDescription>
              )}

              {replyCount > 0 && <ItemDescription>{describeReplies(replyCount)}</ItemDescription>}
            </ItemContent>
          </>
        )}
      </button>
    ),
    [
      canvasPlace,
      hasPage,
      isUnread,
      mark,
      name,
      place,
      replyCount,
      runIcon,
      runTitle,
      shownComment,
      status,
    ],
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
