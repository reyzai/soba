import { useEffect, useRef } from 'react';

import { useTextEditing } from './open-text.ts';
import { toPageEdits } from './page-edits.ts';
import { sendToPage } from './page-messages.ts';
import { useRoom } from './room.ts';

interface PageEditsOptions {
  // Undefined while the page loads.
  readonly frame: HTMLIFrameElement | undefined;
  // The page also shows what this person writes now.
  readonly isPreview: boolean;
  readonly locale: string;
}

// Shows the new texts of the board in a page. A page that opens later gets them once it is loaded.
export function usePageEdits({ frame, isPreview, locale }: PageEditsOptions): void {
  const saved = useRoom(({ textEdits }) => textEdits);
  const drafts = useTextEditing((editing) => (isPreview ? editing.drafts : null));
  const edits = toPageEdits([...saved, ...(drafts?.values() ?? [])], locale);
  const lastSent = useRef<{ frame?: HTMLIFrameElement; text?: string }>({});

  // Most changes are about another language or another message, and the page then hears nothing.
  useEffect(() => {
    const text = JSON.stringify(edits);
    const isSame = lastSent.current.frame === frame && lastSent.current.text === text;

    if (frame !== undefined && !isSame) {
      lastSent.current = { frame, text };
      sendToPage(frame, { edits, type: 'edits' });
    }
  }, [edits, frame]);
}
