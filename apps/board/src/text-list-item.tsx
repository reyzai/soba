import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { useState } from 'react';

import type { TextEdit } from '#server/text-edit.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { CommentTime } from './comment-time.tsx';
import { isInPullRequest } from './describe-edit.ts';
import { formatList } from './format-list.ts';
import { MessageParts } from './message-parts.tsx';
import { toLocaleName } from './message-rows.ts';
import { REFUSAL_TEXTS } from './refusal-texts.ts';
import { TextConflict } from './text-conflict.tsx';
import { usePendingAction } from './use-pending-action.ts';
import { useTextActions } from './use-text-actions.ts';

interface TextListItemProps {
  readonly edit: TextEdit;
  // The item goes away with its button, so the list takes the focus.
  readonly onDrop: () => void;
}

export function TextListItem({ edit, onDrop }: TextListItemProps): JSX.Element {
  const { codeRefusal, codeText, conflict, from, id, locale, people } = edit;
  const { placeholders, publication, savedAt, to } = edit;
  const isHeld = isInPullRequest(edit);
  const language = toLocaleName(locale);
  const refusal = publication?.refusal ?? codeRefusal;
  // The original text goes back over the one that a share wrote.
  const replaced = from === to ? (codeText ?? from) : from;
  const { dropText } = useTextActions();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startDrop] = usePendingAction();

  return (
    <li className="flex items-start gap-3 py-2 first:pt-0 last:pb-0">
      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
        <ins className="wrap-anywhere no-underline" lang={locale}>
          <MessageParts placeholders={placeholders} text={to} />
        </ins>

        <del className="wrap-anywhere text-muted-foreground" lang={locale}>
          <MessageParts placeholders={placeholders} text={replaced} />
        </del>

        <span className="text-xs text-muted-foreground">
          {`${language}, ${formatList(people.map(({ name }) => name))}, ${publication === null ? '' : `published by ${publication.person.name}, `}`}
          <CommentTime editedAt={null} time={publication?.at ?? savedAt} />
        </span>

        {isHeld && (
          <a
            className="w-fit text-xs underline underline-offset-2"
            href={publication?.pullRequest?.url}
            rel="noreferrer"
            target="_blank"
          >
            Open the pull request
          </a>
        )}

        {conflict !== null && <TextConflict text={conflict.text} />}

        {conflict === null && refusal !== null && (
          <p className="text-xs text-destructive">
            {`${publication === null ? 'Not in the code.' : 'Left out of the pull request.'} ${REFUSAL_TEXTS[refusal]}`}
          </p>
        )}

        <p className="text-xs text-destructive empty:hidden" role="alert">
          {error}
        </p>
      </div>

      <Button
        aria-label={`${isHeld ? 'Remove' : 'Drop'} the ${language} text “${to}”`}
        className={capsuleVariants()}
        disabled={isPending}
        focusableWhenDisabled
        size="xs"
        variant="outline"
        onClick={() => {
          startDrop(async () => {
            const failure = await dropText(id);

            setError(failure);

            if (failure === null) {
              onDrop();
            }
          });
        }}
      >
        {isHeld ? 'Remove' : 'Drop'}
      </Button>
    </li>
  );
}
