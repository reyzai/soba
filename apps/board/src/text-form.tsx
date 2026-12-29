import type { FoundText } from '@soba/bridge';
import type { Catalog } from '@soba/bridge/message-texts';
import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { useEffect, useEffectEvent, useRef, useState } from 'react';

import type { MessageRow } from './message-rows.ts';
import type { TextChange } from './page-edits.ts';

import { useBoard } from './board-context.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { findCodeStatus } from './code-status.ts';
import { formatList } from './format-list.ts';
import { findTextProblem, toLocaleName, toMessageRows } from './message-rows.ts';
import {
  closeText,
  dropTextDraft,
  dropTextDrafts,
  saveTextDraft,
  useTextEditing,
} from './open-text.ts';
import { room, useRoom } from './room.ts';
import { TextHolderNote } from './text-holder-note.tsx';
import { findTextHolder, holdText } from './text-lock.ts';
import { TextRow } from './text-row.tsx';
import { usePendingAction } from './use-pending-action.ts';
import { useTextActions } from './use-text-actions.ts';

interface TextFormProps {
  readonly catalog: Catalog;
  readonly found: FoundText;
}

function describeUses(places: number): string | null {
  const others = places - 1;

  if (others < 1) {
    return null;
  }

  return others === 1 ? 'Also used in 1 other place' : `Also used in ${others} other places`;
}

function listLeftOutTexts(rows: readonly MessageRow[]): readonly TextChange[] {
  return rows.flatMap(({ edit, place }) =>
    edit !== undefined && findCodeStatus(edit) === 'left-out' ? [{ ...place, to: edit.to }] : [],
  );
}

// The texts of one message in each language. The message belongs to this person while the form is open, so two
// people never write over each other.
export function TextForm({ catalog, found }: TextFormProps): JSX.Element {
  const { view } = useBoard();
  const form = useRef<HTMLFormElement>(null);
  const { dropText, saveTexts } = useTextActions();
  const connection = useRoom((state) => state.connection);
  const edits = useRoom((state) => state.textEdits);
  const holder = useRoom((state) => findTextHolder(state, found));
  const drafts = useTextEditing((editing) => editing.drafts);
  const [error, setError] = useState<string | null>(null);
  const [isPending, startRequest] = usePendingAction();
  const rows = toMessageRows({ catalog, edits, found, locale: view.locale });
  const changedRows = rows.filter(({ name }) => drafts.has(name));
  const uses = describeUses(catalog.messages[found.key]?.places ?? 1);

  const changedLocales = new Set(changedRows.map(({ place }) => place.locale));

  const otherLocales = [...new Set(rows.map(({ place }) => place.locale))].filter(
    (locale) => !changedLocales.has(locale),
  );

  const takeText = useEffectEvent(() => {
    room.lockText(found);
  });

  // A new connection has no lock.
  useEffect(() => {
    if (connection === 'open') {
      takeText();
    }
  }, [connection]);

  useEffect(
    () => (): void => {
      room.unlockText();
    },
    [],
  );

  function findProblem(row: MessageRow): string | null {
    const draft = drafts.get(row.name);

    return draft === undefined ? null : findTextProblem(draft.to, row, catalog.reserved);
  }

  function save(): void {
    const newTexts = changedRows.flatMap(({ name }) => drafts.get(name) ?? []);
    // A Save without a change tries the texts again that the code did not take.
    const changes = newTexts.length > 0 ? newTexts : listLeftOutTexts(rows);

    if (isPending) {
      return;
    }

    if (changedRows.some((row) => findProblem(row) !== null)) {
      form.current?.querySelector<HTMLElement>('[aria-invalid=true]')?.focus();

      return;
    }

    if (changes.length === 0) {
      closeText();

      return;
    }

    startRequest(async () => {
      const failure = await saveTexts(found, changes);

      setError(failure);

      if (failure === null) {
        dropTextDrafts(found);
        closeText();
      }
    });
  }

  return (
    <form
      className="flex min-h-0 flex-col outline-none"
      ref={form}
      tabIndex={-1}
      onSubmit={(event) => {
        event.preventDefault();
        save();
      }}
    >
      <div className="flex max-h-96 min-h-0 flex-col gap-3 overflow-y-auto p-3 *:shrink-0">
        {holder !== undefined && (
          <TextHolderNote
            hasDraft={changedRows.length > 0}
            holder={holder}
            onTakeOver={() => {
              room.takeOverText(found);
            }}
          />
        )}

        {rows.map((row) => (
          <TextRow
            draft={drafts.get(row.name)}
            isReadOnly={holder !== undefined || isPending}
            key={row.name}
            problem={findProblem(row)}
            row={row}
            onChange={(text) => {
              holdText(found);

              if (text === row.current) {
                dropTextDraft(row.name);
              } else {
                saveTextDraft({
                  ...row.place,
                  base: drafts.get(row.name)?.base ?? row.current,
                  to: text,
                });
              }
            }}
            onDrop={(id) => {
              startRequest(async () => {
                const failure = await dropText(id);

                setError(failure);

                if (failure === null) {
                  dropTextDraft(row.name);
                  // The button is gone with the new text.
                  form.current?.focus();
                }
              });
            }}
            onSubmit={save}
          />
        ))}
      </div>

      <footer className="flex flex-col gap-2 border-t p-3">
        <p className="text-xs text-destructive empty:hidden" role="alert">
          {error}
        </p>

        {changedRows.length > 0 && otherLocales.length > 0 && (
          <p className="text-xs text-muted-foreground">
            {`${formatList(otherLocales.map((locale) => toLocaleName(locale)))} ${otherLocales.length === 1 ? 'keeps its' : 'keep their'} text.`}
          </p>
        )}

        <div className="flex items-center gap-2">
          <span className="min-w-0 flex-1 text-xs text-muted-foreground">{uses}</span>

          <Button
            className={capsuleVariants()}
            disabled={isPending}
            size="sm"
            variant="outline"
            onClick={() => {
              dropTextDrafts(found);
              closeText();
            }}
          >
            Cancel
          </Button>

          {holder === undefined && (
            <Button
              className={capsuleVariants({ variant: 'filled' })}
              disabled={isPending}
              focusableWhenDisabled
              size="sm"
              type="submit"
            >
              {isPending && <Spinner aria-hidden />}
              Save
            </Button>
          )}
        </div>
      </footer>
    </form>
  );
}
