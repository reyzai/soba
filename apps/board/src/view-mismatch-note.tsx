import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';

import type { View } from './view.ts';

import { useBoard } from './board-context.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { LANGUAGES } from './languages.ts';
import { describeSize } from './screen-size.ts';
import { THEMES } from './themes.ts';
import { hasSamePart } from './view.ts';

function findLabel(
  items: readonly { readonly label: string; readonly value: string }[],
  value: string,
): string {
  return items.find((item) => item.value === value)?.label ?? value;
}

// Only what differs from the open view.
function describeView(view: View, open: View): string {
  const parts = [
    !hasSamePart(view, open, 'viewport') && describeSize(view.viewport),
    view.theme !== open.theme && findLabel(THEMES, view.theme),
    view.locale !== open.locale && findLabel(LANGUAGES, view.locale),
  ];

  return parts.filter((part) => part !== false).join(', ');
}

interface ViewMismatchNoteProps {
  readonly view: View;
}

// A comment can be about one theme, size or language, so it says when the open one is another.
export function ViewMismatchNote({ view }: ViewMismatchNoteProps): JSX.Element | null {
  const { changeView, view: open } = useBoard();
  const difference = describeView(view, open);

  return difference === '' ? null : (
    <p className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
      {`Written in ${difference}`}

      <Button
        className={capsuleVariants()}
        size="xs"
        variant="outline"
        onClick={() => {
          changeView(view);
        }}
      >
        Switch view
      </Button>
    </p>
  );
}
