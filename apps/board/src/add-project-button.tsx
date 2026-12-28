import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';

interface AddProjectButtonProps {
  readonly onPress: () => void;
}

export function AddProjectButton({ onPress }: AddProjectButtonProps): JSX.Element {
  return (
    <button
      aria-haspopup="dialog"
      className="flex h-7 w-full items-center gap-2 rounded-md px-2 text-paragraph-0-8125rem outline-none select-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring"
      onClick={onPress}
      type="button"
    >
      {/* The name starts under the names of the projects. */}
      <span className="flex w-6 justify-center text-muted-foreground">
        <BoardIcon className="size-4" symbol="plus" />
      </span>

      <span className="flex-1 text-left">Add Project…</span>
    </button>
  );
}
