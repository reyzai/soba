import type { AnchorPoint } from '@soba/bridge';
import type { JSX, RefObject } from 'react';

import { Popover } from '@soba/ui/components/ui/popover';
import { useRef } from 'react';

import type { BoardThread } from './board-thread.ts';

import { AuthorAvatar } from './author-avatar.tsx';
import { describeReplies, readAuthorName } from './board-thread.ts';
import { changeOpenPin, closePin, toPinName, useOpenComment } from './open-comment.ts';
import { PagePopover } from './page-popover.tsx';
import { PinPlace } from './pin-place.tsx';
import { PinTrigger } from './pin-trigger.tsx';
import { ThreadNote } from './thread-note.tsx';
import { ThreadView } from './thread-view.tsx';
import { ViewMismatchNote } from './view-mismatch-note.tsx';

function describeThread({ comments: [first, ...replies] }: BoardThread): string {
  const name = first === undefined ? '' : readAuthorName(first.author);
  const count = replies.length === 0 ? '' : `, ${describeReplies(replies.length)}`;

  return `Comment by ${name}${count}: ${first?.text ?? ''}`;
}

interface ThreadPinProps {
  // Undefined until the page tells it.
  readonly at: AnchorPoint['at'] | undefined;
  readonly cover: RefObject<HTMLElement | null>;
  readonly isFullView: boolean;
  readonly thread: BoardThread;
}

export function ThreadPin({ at, cover, isFullView, thread }: ThreadPinProps): JSX.Element {
  const { anchor, comments, id, place, point } = thread;
  const name = toPinName(id);
  const field = useRef<HTMLTextAreaElement>(null);
  const isOpen = useOpenComment(({ openPinName }) => openPinName === name);
  const isGone = at === null && anchor?.element !== null;

  return (
    <PinPlace at={at?.point} page={anchor?.page} point={point}>
      <Popover
        onOpenChange={(isNowOpen, { event }) => {
          changeOpenPin(name, isNowOpen, event);
        }}
        open={isOpen}
      >
        <PinTrigger label={describeThread(thread)}>
          {comments[0] && <AuthorAvatar author={comments[0].author} />}
        </PinTrigger>

        <PagePopover
          label="Comment"
          className="w-80 gap-0 p-0"
          initialFocus={field}
          isFullView={isFullView}
          side="right"
        >
          <ThreadView
            field={field}
            findNextFocus={() => cover.current ?? document.querySelector('main')}
            thread={thread}
            onClose={() => {
              closePin(name);
            }}
          >
            {isGone && (
              <ThreadNote>
                What this comment points at is not on the page now. The pin shows where it was.
              </ThreadNote>
            )}

            {place?.view && <ViewMismatchNote view={place.view} />}
          </ThreadView>
        </PagePopover>
      </Popover>
    </PinPlace>
  );
}
