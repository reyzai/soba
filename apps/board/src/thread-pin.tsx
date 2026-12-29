import type { AnchorPoint } from '@soba/bridge';
import type { JSX, RefObject } from 'react';

import { Popover } from '@soba/ui/components/ui/popover';
import { useRef } from 'react';

import type { BoardThread } from './board-thread.ts';

import { findMarkedRun, useThreadRuns } from './agent-runs.ts';
import { AuthorAvatar } from './author-avatar.tsx';
import { describeReplies, describeUnread, readAuthorName } from './board-thread.ts';
import { changeOpenPin, closePin, toPinName, useOpenComment } from './open-comment.ts';
import { PagePopover } from './page-popover.tsx';
import { PinPlace } from './pin-place.tsx';
import { PinTrigger } from './pin-trigger.tsx';
import { RunIcon } from './run-icon.tsx';
import { ThreadNote } from './thread-note.tsx';
import { ThreadView } from './thread-view.tsx';
import { useUnreadThreadIds } from './threads.ts';
import { useMyPersonId } from './use-my-person-id.ts';
import { ViewMismatchNote } from './view-mismatch-note.tsx';

function describeThread({ comments: [first, ...replies] }: BoardThread): string {
  const name = first === undefined ? '' : readAuthorName(first.author);
  const count = replies.length === 0 ? '' : `, ${describeReplies(replies.length)}`;

  return `Comment by ${name}${count}: ${first?.text ?? ''}`;
}

// The marks at the end of a sentence in every script, also before an end quote or bracket.
const SENTENCE_END = /[\p{Sentence_Terminal}…][\p{Pe}\p{Pf}"']*$/u;

function addSentence(text: string, next: string): string {
  return `${text}${SENTENCE_END.test(text) ? '' : '.'} ${next}`;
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
  const field = useRef<HTMLDivElement>(null);
  const isOpen = useOpenComment(({ openPinName }) => openPinName === name);
  const isUnread = useUnreadThreadIds().has(id);
  const myId = useMyPersonId();
  const run = findMarkedRun(useThreadRuns(thread));

  const label = [
    describeThread(thread),
    ...(run === undefined ? [] : [run.title]),
    ...(isUnread ? [describeUnread(thread, myId)] : []),
  ].reduce((text, next) => addSentence(text, next));

  const isGone = at === null && anchor?.element !== null;

  return (
    <PinPlace at={at?.point} page={anchor?.page} point={point}>
      <Popover
        onOpenChange={(isNowOpen, { event }) => {
          changeOpenPin(name, isNowOpen, event);
        }}
        open={isOpen}
      >
        <PinTrigger label={label}>
          {comments[0] && <AuthorAvatar author={comments[0].author} />}

          {run !== undefined && (
            <span className="absolute -right-1 -bottom-1 flex size-4 items-center justify-center rounded-full bg-popover text-foreground shadow-sm ring-1 ring-foreground/15">
              <RunIcon className="size-3" icon={run.icon} />
            </span>
          )}

          {isUnread && (
            <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full bg-primary ring-2 ring-popover" />
          )}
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
