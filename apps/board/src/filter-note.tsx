import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';

import { useBoard } from './board-context.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { toScopeLabel } from './change-filter.ts';

// Says over the lists why they are short. It stays while a list scrolls.
export function FilterNote(): JSX.Element | null {
  const { changes, filter, name } = useBoard();
  const { scope, setScope, status } = filter;

  if (scope === null) {
    return null;
  }

  const emptyText = changes?.states.size === 0 ? 'Nothing changed' : null;

  return (
    <div className="flex flex-col gap-0.5 px-2.5 pb-2.5 text-xs text-muted-foreground">
      <div className="flex h-6 items-center justify-between gap-2 pl-row-start">
        <span className="truncate">{toScopeLabel(scope, name)}</span>

        <Button
          className={capsuleVariants({ variant: 'plain' })}
          size="xs"
          variant="ghost"
          onClick={() => {
            setScope(null);
          }}
        >
          Show all
        </Button>
      </div>

      <output className="pl-row-start empty:hidden">{status ?? emptyText}</output>
    </div>
  );
}
