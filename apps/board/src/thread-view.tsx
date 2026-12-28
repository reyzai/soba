import type { JSX, ReactNode, RefObject } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Button } from '@soba/ui/components/ui/button';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { useEffect, useRef, useState, useTransition } from 'react';

import type { BoardThread } from './board-thread.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { CommentForm } from './comment-form.tsx';
import { CommentItem } from './comment-item.tsx';
import { toReplyDraftName } from './drafts.ts';
import { useThreadActions } from './use-thread-actions.ts';

interface ThreadViewProps {
  // What a person must know of the place of the thread.
  readonly children: ReactNode;
  readonly field: RefObject<HTMLTextAreaElement | null>;
  // Takes the focus after the deletion of the thread.
  readonly findNextFocus: () => HTMLElement | null;
  readonly onClose: () => void;
  readonly thread: BoardThread;
}

export function ThreadView(props: ThreadViewProps): JSX.Element {
  const { children, field, findNextFocus, onClose, thread } = props;
  const { comments, id, status } = thread;
  const { addReply, setStatus } = useThreadActions();
  const list = useRef<HTMLOListElement>(null);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startChange] = useTransition();
  const isResolved = status === 'resolved';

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
          className="relative -mr-4 flex max-h-80 min-h-0 flex-col gap-4 overflow-y-auto pr-4 *:shrink-0"
          ref={list}
        >
          {comments.map((comment, index) => (
            <CommentItem
              comment={comment}
              findNextFocus={index === 0 ? findNextFocus : (): HTMLElement | null => field.current}
              key={comment.id}
              replyCount={index === 0 ? comments.length - 1 : 0}
              threadId={id}
            />
          ))}
        </ol>

        <CommentForm
          field={field}
          draftName={toReplyDraftName(id)}
          label="Reply"
          sendLabel="Send reply"
          onSend={async (text, requestId) => addReply(id, { requestId, text })}
        />
      </div>
    </section>
  );
}
