import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Popover, PopoverContent, PopoverTrigger } from '@soba/ui/components/ui/popover';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { useState, useTransition } from 'react';

import { useBoard } from './board-context.ts';
import { isFirstBoard } from './boards.ts';
import { CanvasNote } from './canvas-note.tsx';
import { capsuleVariants } from './capsule-variants.ts';
import { useHaveCatalogsFailed } from './catalogs.ts';
import { isOverPopovers } from './layers.ts';
import { useHiddenDraftCount, useTextEditing } from './open-text.ts';
import { useRoom } from './room.ts';
import { TextList } from './text-list.tsx';
import { useTextActions } from './use-text-actions.ts';

const LIST_BUTTON = (
  <Button className={capsuleVariants({ variant: 'plain' })} size="sm" variant="ghost" />
);

function describeCount(count: number, kind: 'new' | 'published' | 'unsaved'): string {
  return count === 1 ? `1 ${kind} text` : `${count} ${kind} texts`;
}

// What stops a person from changing a text, or nothing.
function describeLoadProblem(haveCatalogsFailed: boolean, hasEditorFailed: boolean): string | null {
  if (hasEditorFailed) {
    return 'The editor did not load. Load the board again.';
  }

  return haveCatalogsFailed
    ? 'The texts did not load. Publish the pages again, or leave this mode and come back.'
    : null;
}

// The new texts of the board, over the toolbar in the Text mode. Only a press here publishes them, and only on
// the first board: the pull request takes its texts from there.
export function TextBar(): JSX.Element {
  const { name: boardName } = useBoard();
  const edits = useRoom((state) => state.textEdits);
  const haveCatalogsFailed = useHaveCatalogsFailed();
  const hasEditorFailed = useTextEditing((editing) => editing.hasEditorFailed);
  const { publishTexts } = useTextActions();
  const [error, setError] = useState<string | null>(null);
  const [isPending, startPublish] = useTransition();
  const newEdits = edits.filter(({ publication }) => publication === null);
  const publishedCount = edits.length - newEdits.length;
  const canPublish = boardName !== undefined && isFirstBoard(boardName);

  const draftCount = useHiddenDraftCount();

  const counts = [
    ...(newEdits.length > 0 ? [describeCount(newEdits.length, 'new')] : []),
    ...(publishedCount > 0 ? [describeCount(publishedCount, 'published')] : []),
  ];

  // The editor keeps what a person did not save, also once it is closed.
  const unsavedNote = draftCount > 0 ? describeCount(draftCount, 'unsaved') : null;
  const notes = [...(unsavedNote === null ? [] : [unsavedNote]), ...counts];

  return (
    <>
      <CanvasNote text={describeLoadProblem(haveCatalogsFailed, hasEditorFailed) ?? error} />
      <output className="sr-only">{notes.join(', ')}</output>

      {notes.length === 0 ? (
        <CanvasNote text="Press a text on a page to change it." />
      ) : (
        <div className="pointer-events-auto flex items-center gap-1 rounded-full bg-toolbar shadow-raised">
          {unsavedNote !== null && (
            <p aria-hidden className="px-3 py-1.5 text-xs text-muted-foreground">
              {unsavedNote}
            </p>
          )}

          {counts.length > 0 && (
            <Popover
              onOpenChange={(isOpen, { cancel, event }) => {
                if (!isOpen && isOverPopovers(event)) {
                  cancel();
                }
              }}
            >
              <PopoverTrigger render={LIST_BUTTON}>{counts.join(', ')}</PopoverTrigger>

              <PopoverContent
                aria-label="New texts"
                className="w-96 bg-panel p-0"
                side="top"
                sideOffset={10}
              >
                <TextList edits={edits} />
              </PopoverContent>
            </Popover>
          )}

          {!canPublish && counts.length > 0 && (
            <p className="pr-3 text-xs text-muted-foreground">Publish is on the main board.</p>
          )}

          {canPublish && newEdits.length > 0 && (
            <Button
              className={capsuleVariants({ variant: 'filled' })}
              disabled={isPending}
              focusableWhenDisabled
              size="sm"
              onClick={() => {
                startPublish(async () => {
                  setError(await publishTexts(newEdits.map(({ id }) => id)));
                });
              }}
            >
              {isPending && <Spinner aria-hidden />}
              Publish
            </Button>
          )}
        </div>
      )}
    </>
  );
}
