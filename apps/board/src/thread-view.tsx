import type { JSX, ReactNode, RefObject } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { startTransition, useEffect, useEffectEvent, useRef, useState } from 'react';

import type { BoardThread } from './board-thread.ts';

import { AgentRunNote } from './agent-run-note.tsx';
import { hasQuestion, useThreadRuns } from './agent-runs.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { CommentForm } from './comment-form.tsx';
import { CommentItem } from './comment-item.tsx';
import { toReplyDraftName } from './drafts.ts';
import { findReplyStart } from './reply-start.ts';
import { useRoom } from './room.ts';
import { useUnreadThreadIds } from './threads.ts';
import { useMyPersonId } from './use-my-person-id.ts';
import { usePendingAction } from './use-pending-action.ts';
import { useThreadActions } from './use-thread-actions.ts';

interface ThreadViewProps {
  // What a person must know of the place of the thread.
  readonly children: ReactNode;
  readonly field: RefObject<HTMLDivElement | null>;
  // Takes the focus after the deletion of the thread.
  readonly findNextFocus: () => HTMLElement | null;
  readonly onClose: () => void;
  readonly thread: BoardThread;
}

export function ThreadView(props: ThreadViewProps): JSX.Element {
  const { children, field, findNextFocus, onClose, thread } = props;
  const { comments, id, status } = thread;
  const { addReply, markRead, setStatus } = useThreadActions();
  const isUnread = useUnreadThreadIds().has(id);
  const list = useRef<HTMLOListElement>(null);
  const [error, setError] = useState<string | null>(null);
  const isReconnecting = useRoom(({ connection }) => connection === 'reconnecting');
  const [isPending, startChange] = usePendingAction();
  const runs = useThreadRuns(thread);
  const start = findReplyStart(thread, hasQuestion(runs), useMyPersonId());
  const isResolved = status === 'resolved';

  const participantIds = comments.flatMap(({ author }) =>
    author.kind === 'person' ? [author.id] : [],
  );

  // A look at the thread is enough. It takes the mark away. A message that did not arrive goes again with the next
  // connection.
  const readMentions = useEffectEvent(() => {
    startTransition(async () => {
      await markRead(id);
    });
  });

  useEffect(() => {
    if (isUnread && !isReconnecting) {
      readMentions();
    }
  }, [isReconnecting, isUnread]);

  // The newest reply stands at the end.
  useEffect(() => {
    const last = list.current?.children.item(comments.length - 1);

    if (last instanceof HTMLElement) {
      list.current?.scrollTo({ top: last.offsetTop });
    }
  }, [comments.length]);

  function changeStatus(): void {
    startChange(async () => {
      const answer = await setStatus(id, isResolved ? 'open' : 'resolved');

      setError('error' in answer ? answer.error : null);
    });
  }

  return (
    <section aria-label="Comment" className="flex min-h-0 flex-col text-sm">
      <header className="flex items-center gap-1 border-b py-2 pr-2 pl-4">
        <h2 className="flex-1 font-medium">{isResolved ? 'Resolved' : 'Comment'}</h2>

        <Button
          className={capsuleVariants()}
          disabled={isPending}
          focusableWhenDisabled
          onClick={changeStatus}
          size="sm"
          variant="ghost"
        >
          {isPending ? (
            <Spinner aria-hidden />
          ) : (
            <BoardIcon symbol={isResolved ? 'arrow.counterclockwise' : 'checkmark.circle'} />
          )}

          {isResolved ? 'Reopen' : 'Resolve'}
        </Button>

        <Button
          className={capsuleVariants()}
          aria-label="Close"
          onClick={onClose}
          size="icon-sm"
          variant="ghost"
        >
          <BoardIcon symbol="xmark" />
        </Button>
      </header>

      <div className="flex min-h-0 flex-col gap-4 p-4">
        <p className="text-xs text-destructive empty:hidden" role="alert">
          {error}
        </p>

        {children}

        <ol
          className="relative -mr-4 -mb-1 flex max-h-80 min-h-0 flex-col gap-4 overflow-y-auto pr-4 pb-1 *:shrink-0"
          ref={list}
        >
          {comments.map((comment, index) => (
            <CommentItem
              comment={comment}
              findNextFocus={index === 0 ? findNextFocus : (): HTMLElement | null => field.current}
              key={comment.id}
              participantIds={participantIds}
              replyCount={index === 0 ? comments.length - 1 : 0}
              threadId={id}
            />
          ))}
        </ol>

        {runs.length > 0 && (
          <div className="flex flex-col gap-2">
            {runs.map((run) => (
              <AgentRunNote key={run.id} run={run} />
            ))}
          </div>
        )}

        <CommentForm
          field={field}
          firstText={start.firstText}
          draftName={toReplyDraftName(id)}
          label="Reply"
          participantIds={participantIds}
          sendLabel="Send reply"
          placeholder={start.placeholder}
          onSend={async (comment, requestId) => addReply(id, { ...comment, requestId })}
        />
      </div>
    </section>
  );
}
