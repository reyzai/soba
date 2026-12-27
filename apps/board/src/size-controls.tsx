import type { JSX } from 'react';

import { Separator } from '@soba/ui/components/ui/separator';

import { FullHeightToggle } from './full-height-toggle.tsx';
import { describeSize } from './screen-size.ts';
import { SizeToggle } from './size-toggle.tsx';
import { useScreenSize } from './use-screen-size.ts';

interface SizeControlsProps {
  // Side by side, the canvas can show every configured size, so nobody picks one.
  readonly areAllShown: boolean;
}

// The size of the pages: a configured one, or the free one that a person gave a card with its handles.
export function SizeControls({ areAllShown }: SizeControlsProps): JSX.Element {
  const { size } = useScreenSize();

  return (
    <>
      {!areAllShown && size.isFree && (
        <span className="text-paragraph-0-8125rem text-muted-foreground tabular-nums">
          {describeSize(size)}
        </span>
      )}

      {/* The names set the width, and the toggle behind the line sets the height. */}
      <div className="flex items-center rounded-full bg-muted p-0.5">
        {!areAllShown && (
          <>
            <SizeToggle className="data-[variant=segmented]:bg-transparent data-[variant=segmented]:p-0" />
            <Separator className="m-1" orientation="vertical" />
          </>
        )}

        <FullHeightToggle />
      </div>
    </>
  );
}
