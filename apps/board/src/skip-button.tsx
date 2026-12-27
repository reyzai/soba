import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';

interface SkipButtonProps {
  readonly onPress: () => void;
}

// The first stop of the Tab key. It shows only while it has the focus.
export function SkipButton({ onPress }: SkipButtonProps): JSX.Element {
  return (
    <div className="fixed top-2 left-2 z-skip-button">
      <Button
        className={cn(capsuleVariants({ variant: 'filled' }), 'sr-only focus:not-sr-only')}
        onClick={onPress}
      >
        Skip to the states
      </Button>
    </div>
  );
}
