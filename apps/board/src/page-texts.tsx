import type { FoundText } from '@soba/bridge';
import type { JSX } from 'react';

import { lazy, startTransition, Suspense, useEffect, useRef, useState } from 'react';

import { useBoard } from './board-context.ts';
import { loadCatalogs, useCatalogs } from './catalogs.ts';
import { closeText, markEditorFailed, openText, useTextEditing } from './open-text.ts';
import { PageCover } from './page-cover.tsx';
import { sendToPage } from './page-messages.ts';
import { TextOutline } from './text-outline.tsx';
import { useKeptTextPress } from './use-kept-text-press.ts';
import { usePageEdits } from './use-page-edits.ts';

function renderNothing(): null {
  return null;
}

// The editor is a large part of the code, and most visits open no text.
const TextEditor = lazy(async () => {
  try {
    const editor = await import('./text-editor.tsx');

    return { default: editor.TextEditor };
  } catch {
    markEditorFailed();

    return { default: renderNothing };
  }
});

interface PageTextsProps {
  readonly card: string;
  // Undefined while the page loads.
  readonly frame: HTMLIFrameElement | undefined;
  // The Text mode is on, and a press opens a text.
  readonly isOn: boolean;
  // The keyboard finds the next text on this page.
  readonly isTarget: boolean;
  readonly storyUrl: string;
}

// The new texts of one page, and in the Text mode the way to change one. The page says only which text stands
// at a point. The editor opens with a press on the cover, and nothing that a page sends opens it. A press on the
// picture of a page opens the text as soon as the page is there and says which one it is.
export function PageTexts(props: PageTextsProps): JSX.Element | null {
  const { card, frame, isOn, isTarget, storyUrl } = props;
  const { view } = useBoard();
  const catalogs = useCatalogs(storyUrl);
  const open = useTextEditing((editing) => editing.openText);
  const [found, setFound] = useState<FoundText | null>(null);
  const cover = useRef<HTMLButtonElement>(null);
  const outline = useRef<HTMLDivElement>(null);
  const isOpenHere = isOn && open?.card === card;

  useEffect(() => {
    if (isOn) {
      startTransition(async () => {
        await loadCatalogs(storyUrl);
      });
    }
  }, [isOn, storyUrl]);

  const keepPress = useKeptTextPress({ card, frame, isOn, storyUrl });

  usePageEdits({ frame, isPreview: isOpenHere, locale: view.locale });

  useEffect(() => {
    if (!isOn || frame === undefined) {
      return undefined;
    }

    const untilOff = new AbortController();

    frame.addEventListener(
      'page-message',
      ({ message }) => {
        if (message.type === 'text') {
          setFound(message.text);
        }
      },
      { signal: untilOff.signal },
    );

    return (): void => {
      untilOff.abort();
      setFound(null);
    };
  }, [frame, isOn]);

  // The mode can end with the editor open.
  useEffect(() => {
    if (!isOpenHere) {
      return undefined;
    }

    return closeText;
  }, [isOpenHere]);

  const shown = isOpenHere ? (found ?? open.found) : found;
  const message = shown === null ? undefined : catalogs?.[shown.catalog]?.messages[shown.key];

  if (!isOn) {
    return null;
  }

  return (
    <>
      <PageCover
        action="edit"
        isTarget={isTarget}
        label={`Change a text on ${card}`}
        ref={cover}
        onPlace={(point) => {
          if (frame === undefined) {
            keepPress(point);
          } else if (found !== null && message !== undefined) {
            openText({ card, found });
          }
        }}
        onPoint={(point) => {
          // The text in the editor keeps its outline.
          if (isOpenHere || frame === undefined) {
            return;
          }

          if (point === null) {
            setFound(null);
          } else {
            sendToPage(frame, { point, type: 'find-text' });
          }
        }}
        onScroll={undefined}
      />

      {shown !== null && message !== undefined && (
        <TextOutline isOpen={isOpenHere} ref={outline} text={shown} />
      )}

      {isOpenHere && catalogs && (
        <Suspense>
          <TextEditor
            anchor={outline}
            catalogs={catalogs}
            cover={cover}
            found={open.found}
            key={`${open.found.catalog}|${open.found.key}`}
          />
        </Suspense>
      )}
    </>
  );
}
