import type { JSX } from 'react';

import { Kbd } from '@soba/ui/components/ui/kbd';
import { TooltipContent } from '@soba/ui/components/ui/tooltip';

interface ToolHintProps {
  readonly label: string;
  readonly shortcut: string;
}

export function ToolHint({ label, shortcut }: ToolHintProps): JSX.Element {
  return (
    <TooltipContent>
      {label}
      <Kbd>{shortcut}</Kbd>
    </TooltipContent>
  );
}
