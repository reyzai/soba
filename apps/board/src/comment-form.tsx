import type { JSX, RefObject, SubmitEvent } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  InputGroup,
  InputGroupAddon,
  InputGroupButton,
  InputGroupTextarea,
} from '@soba/ui/components/ui/input-group';
import { Label } from '@soba/ui/components/ui/label';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { startTransition, useId, useRef } from 'react';

import { MAX_TEXT_LENGTH } from '#server/thread.ts';

import type { ThreadAnswer } from './thread-requests.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { changeDraft, dropDraft, saveDraft, useDraft } from './drafts.ts';

interface CommentFormProps {
  // What ends the form without a send.
  readonly cancelLabel?: string;
  readonly draftName: string;
  readonly field: RefObject<HTMLTextAreaElement | null>;
  readonly firstText?: string;
  readonly label: string;
  readonly onCancel?: () => void;
  readonly onSend: (text: string, requestId: string) => Promise<ThreadAnswer>;
  readonly sendLabel: string;
}

// Enter sends the text, and Shift with Enter starts a line. The text stays until the server has it.
export function CommentForm(props: CommentFormProps): JSX.Element {
  const { cancelLabel, draftName, field, firstText = '', label } = props;
  const { onCancel, onSend, sendLabel } = props;
  const draft = useDraft(draftName);
  const errorId = useId();
  const fieldId = useId();

  // Safari ends the composition of a word before the Enter that confirms it, and this Enter sends
  // nothing.
  const hasJustComposed = useRef(false);

  // The answer can come after the form closed and opened again.
  const isSending = draft?.isSending === true;
  const error = draft?.error ?? null;
  const text = draft?.text ?? firstText;

  function send(event: SubmitEvent): void {
    event.preventDefault();

    if (isSending || text.trim() === '') {
      return;
    }

    const { requestId } = saveDraft(draftName, text);

    changeDraft(draftName, { isSending: true });

    startTransition(async () => {
      const answer = await onSend(text.trim(), requestId);

      if ('error' in answer) {
        changeDraft(draftName, { error: answer.error, isSending: false });
      } else {
        dropDraft(draftName);
      }
    });
  }

  return (
    <form className="flex flex-col gap-1" onSubmit={send}>
      <div className="flex flex-col gap-0.5">
        <Label htmlFor={fieldId}>{label}</Label>

        <InputGroup>
          <InputGroupTextarea
            aria-describedby={error === null ? undefined : errorId}
            aria-invalid={error !== null}
            className="max-h-40 min-h-9"
            id={fieldId}
            maxLength={MAX_TEXT_LENGTH}
            readOnly={isSending}
            ref={field}
            value={text}
            onChange={({ target }) => {
              saveDraft(draftName, target.value);
            }}
            onCompositionEnd={() => {
              hasJustComposed.current = true;
            }}
            onFocus={({ currentTarget }) => {
              // A kept draft goes on at its end.
              currentTarget.setSelectionRange(text.length, text.length);
            }}
            onKeyDown={(event) => {
              const { currentTarget, key, nativeEvent, shiftKey } = event;

              if (key !== 'Enter' || shiftKey || nativeEvent.isComposing) {
                return;
              }

              event.preventDefault();

              if (!hasJustComposed.current) {
                currentTarget.form?.requestSubmit();
              }
            }}
            onKeyUp={() => {
              hasJustComposed.current = false;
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
