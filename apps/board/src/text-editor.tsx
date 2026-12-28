import type { FoundText } from '@soba/bridge';
import type { Catalogs } from '@soba/bridge/message-texts';
import type { JSX, RefObject } from 'react';

import { Popover } from '@soba/ui/components/ui/popover';
import { useRef } from 'react';

import { isOverPopovers } from './layers.ts';
import { closeText } from './open-text.ts';
import { PagePopover } from './page-popover.tsx';
import { TextForm } from './text-form.tsx';

interface TextEditorProps {
  // The outline of the text on the page.
  readonly anchor: RefObject<HTMLElement | null>;
  readonly catalogs: Catalogs;
  // Takes the focus back.
  readonly cover: RefObject<HTMLElement | null>;
  readonly found: FoundText;
}

function moveCaretToEnd(field: HTMLElement): void {
  const selection = getSelection();

  selection?.selectAllChildren(field);
  selection?.collapseToEnd();
}

export function TextEditor({
  anchor,
  catalogs,
  cover,
  found,
}: TextEditorProps): JSX.Element | null {
  const popup = useRef<HTMLDivElement>(null);
  const catalog = catalogs[found.catalog];

  if (catalog === undefined) {
    return null;
  }

  return (
    <Popover
      open
      onOpenChange={(isOpen, { event }) => {
        if (!isOpen && !isOverPopovers(event)) {
          closeText();
        }
      }}
    >
      <PagePopover
        anchor={anchor}
        label="Change the text"
        className="w-96 gap-0 bg-panel p-0"
        finalFocus={cover}
        initialFocus={() => {
          const field = popup.current?.querySelector<HTMLElement>('[contenteditable=true]') ?? null;

          if (field !== null) {
            moveCaretToEnd(field);
          }

          return field ?? true;
        }}
        isFullView={false}
        ref={popup}
        sideOffset={10}
      >
        <TextForm catalog={catalog} found={found} />
      </PagePopover>
    </Popover>
  );
}
