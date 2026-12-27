import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';

import type { StateChange } from './state-changes.ts';

interface StateChangeBadgeProps {
  readonly change: StateChange;
}

// Marks a state that only this version or only the baseline has.
export function StateChangeBadge({ change }: StateChangeBadgeProps): JSX.Element {
  return (
    <Badge
      className="border-transparent font-semibold dark:border-transparent"
      size="xs"
      variant={change === 'new' ? 'info-light' : 'destructive-light'}
    >
      {change === 'new' ? 'New' : 'Removed'}
    </Badge>
  );
}
