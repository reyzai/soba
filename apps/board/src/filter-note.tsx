import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';

import { capsuleVariants } from './capsule-variants.ts';

interface FilterNoteProps {
  readonly onEnd: () => void;
}

// Says over the lists why they are short. It stays while a list scrolls.
export function FilterNote({ onEnd }: FilterNoteProps): JSX.Element {
  return (
    <div className="flex h-6 items-center justify-between gap-2 pl-row-start text-xs text-muted-foreground">
      <output className="truncate">New and removed only</output>

      <Button
        className={capsuleVariants({ variant: 'plain' })}
        size="xs"
        variant="ghost"
        onClick={onEnd}
      >
        Show all
      </Button>
    </div>
  );
}
