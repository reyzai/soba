import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';

import type { StateChange } from './state-changes.ts';

interface StateChangeBadgeProps {
  readonly change: StateChange;
}

const LABELS = { changed: 'Changed', new: 'New', removed: 'Removed' } as const;

const VARIANTS = {
  changed: 'warning-light',
  new: 'info-light',
  removed: 'destructive-light',
} as const;

// Marks a state that only this version or only the baseline has, or that looks different.
export function StateChangeBadge({ change }: StateChangeBadgeProps): JSX.Element {
  return (
    <Badge
      className="border-transparent font-semibold dark:border-transparent"
      size="xs"
      variant={VARIANTS[change]}
    >
      {LABELS[change]}
    </Badge>
  );
}
