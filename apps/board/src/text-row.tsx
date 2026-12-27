import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { useId } from 'react';

import type { MessageRow } from './message-rows.ts';
import type { UnsavedText } from './open-text.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { describeEdit } from './describe-edit.ts';
import { formatList } from './format-list.ts';
import { MessageField } from './message-field.tsx';
import { MessageParts } from './message-parts.tsx';
import { listMissingVariables, toLocaleName } from './message-rows.ts';

interface TextRowProps {
  readonly draft: UnsavedText | undefined;
  readonly isReadOnly: boolean;
  readonly onChange: (text: string) => void;
  readonly onDrop: (id: number) => void;
  readonly onSubmit: () => void;
  // Nothing for a text that the server takes.
  readonly problem: string | null;
  readonly row: MessageRow;
}

// One language of a message, or one of its forms.
export function TextRow(props: TextRowProps): JSX.Element {
  const { draft, isReadOnly, onChange, onDrop, onSubmit, problem, row } = props;
  const { current, edit, isShown, original, place } = row;
  const { form, placeholders, text } = original;
  const value = draft?.to ?? current;
  const isOutdated = draft !== undefined && draft.base !== current && draft.to !== current;
  const labelId = useId();
  const newerTextId = useId();
  const noteId = useId();
  const language = toLocaleName(place.locale);
  const missingVariables = listMissingVariables(value, placeholders);

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline gap-1.5 text-xs text-muted-foreground">
        <span className="flex items-baseline gap-1.5" id={labelId}>
          <span className="font-medium">{language}</span>
          {form !== null && <span>{form}</span>}
        </span>

        {isShown && form !== null && <span className="ml-auto">On this page</span>}
      </div>

      <MessageField
        describedBy={`${newerTextId} ${noteId}`}
        isInvalid={problem !== null}
        isReadOnly={isReadOnly}
        labelledBy={labelId}
        locale={place.locale}
        missingVariables={missingVariables}
        placeholders={placeholders}
        value={value}
        onChange={onChange}
        onSubmit={onSubmit}
      />

      <output className="text-xs wrap-anywhere empty:sr-only" id={newerTextId}>
        {isOutdated && (
          <>
            {`${edit?.people.at(-1)?.name ?? 'The code'} has another text now, and Save replaces it: `}

            <span lang={place.locale}>
              <MessageParts placeholders={placeholders} text={current} />
            </span>
          </>
        )}
      </output>

      <div className="flex flex-col gap-1 text-xs text-muted-foreground empty:hidden" id={noteId}>
        {problem !== null &&
          (missingVariables.length === 0 ? (
            <p className="text-destructive">{problem}</p>
          ) : (
            // The buttons above show the same to everybody else.
            <p className="sr-only">{`Missing ${formatList(missingVariables)}.`}</p>
          ))}

        {edit !== undefined && (
          <div className="flex items-start gap-2">
            <p className="min-w-0 flex-1 wrap-anywhere">
              {`${describeEdit(edit)}. Before: `}

              <span lang={place.locale}>
                <MessageParts placeholders={placeholders} text={text} />
              </span>
            </p>

            {!isReadOnly && (
              <Button
                aria-label={`Drop the new ${form === null ? language : `${language} ${form}`} text`}
                className={capsuleVariants()}
                size="xs"
                variant="outline"
                onClick={() => {
                  onDrop(edit.id);
                }}
              >
                Drop
              </Button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
