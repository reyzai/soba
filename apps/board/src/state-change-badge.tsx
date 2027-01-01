import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';

import type { StateMark } from './state-changes.ts';

interface StateChangeBadgeProps {
  readonly change: StateMark;
}

const LABELS = {
  changed: 'Changed',
  new: 'New',
  removed: 'Removed',
  unchecked: 'Not compared',
} as const;

const VARIANTS = {
  changed: 'warning-light',
  new: 'info-light',
  removed: 'destructive-light',
  unchecked: 'secondary',
} as const;

// Marks a state that only this version or only the baseline has, whose code changed, or that has no answer yet.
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
