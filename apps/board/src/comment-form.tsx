import type { JSX, RefObject, SubmitEvent } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { InputGroup, InputGroupAddon, InputGroupButton } from '@soba/ui/components/ui/input-group';
import { Label } from '@soba/ui/components/ui/label';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { startTransition, useId, useRef } from 'react';

import type { CommentText } from './mention.ts';
import type { ThreadAnswer } from './thread-requests.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { CommentField } from './comment-field.tsx';
import { changeDraft, dropDraft, saveDraft, useDraft } from './drafts.ts';
import { findTextProblem, NO_TEXT, removeOuterSpace } from './mention.ts';

const NOBODY: readonly string[] = [];

interface CommentFormProps {
  // What ends the form without a send.
  readonly cancelLabel?: string;
  readonly draftName: string;
  readonly field: RefObject<HTMLDivElement | null>;
  readonly firstText?: CommentText;
  // A change of a comment that is there already.
  readonly isEdit?: boolean;
  readonly label: string;
  readonly onCancel?: () => void;
  readonly onSend: (comment: CommentText, requestId: string) => Promise<ThreadAnswer>;
  // The people of the open thread. They stand first in the list after an "@".
  readonly participantIds?: readonly string[];
  readonly placeholder?: string | undefined;
  readonly sendLabel: string;
}

// Enter sends the text, and Shift with Enter starts a line. The text stays until the server has it.
export function CommentForm(props: CommentFormProps): JSX.Element {
  const { cancelLabel, draftName, field, firstText = NO_TEXT, isEdit = false, label } = props;
  const { onCancel, onSend, participantIds = NOBODY, placeholder, sendLabel } = props;
  const draft = useDraft(draftName);
  const errorId = useId();
  const form = useRef<HTMLFormElement>(null);
  const labelId = useId();

  // The answer can come after the form closed and opened again.
  const isSending = draft?.isSending === true;
  const comment: CommentText = draft ?? firstText;
  const problem = findTextProblem(comment);
  const error = problem ?? draft?.error ?? null;

  function send(event: SubmitEvent): void {
    event.preventDefault();

    if (isSending || problem !== null || comment.text.trim() === '') {
      return;
    }

    const { requestId } = saveDraft(draftName, comment);

    changeDraft(draftName, { isSending: true });

    startTransition(async () => {
      const answer = await onSend(removeOuterSpace(comment), requestId);

      if ('error' in answer) {
        changeDraft(draftName, { error: answer.error, isSending: false });
      } else {
        dropDraft(draftName);
      }
    });
  }

  return (
    <form className="flex flex-col gap-1" ref={form} onSubmit={send}>
      <div className="flex flex-col gap-0.5">
        <Label id={labelId}>{label}</Label>

        <InputGroup>
          <CommentField
            describedBy={error === null ? undefined : errorId}
            field={field}
            isEdit={isEdit}
            isInvalid={error !== null}
            isReadOnly={isSending}
            labelledBy={labelId}
            participantIds={participantIds}
            placeholder={placeholder ?? 'Type @ to mention someone'}
            value={comment}
            onChange={(changed) => {
              saveDraft(draftName, changed);
            }}
            onSubmit={() => {
              form.current?.requestSubmit();
            }}
          />

          <InputGroupAddon align="block-end" className="justify-end pt-0">
            {onCancel !== undefined && (
              <InputGroupButton
                className={capsuleVariants()}
                disabled={isSending}
                onClick={() => {
                  dropDraft(draftName);
                  onCancel();
                }}
              >
                {cancelLabel}
              </InputGroupButton>
            )}

            <InputGroupButton
              className={capsuleVariants({ variant: 'filled' })}
              aria-label={sendLabel}
              disabled={isSending}
              size="icon"
              type="submit"
              variant="default"
            >
              {isSending ? <Spinner aria-hidden /> : <BoardIcon symbol="arrow.up" />}
            </InputGroupButton>
          </InputGroupAddon>
        </InputGroup>
      </div>

      <p className="text-xs text-destructive empty:hidden" id={errorId} role="alert">
        {error}
      </p>
    </form>
  );
}
