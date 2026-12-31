import type { JSX } from 'react';

import { Spinner } from '@soba/ui/components/ui/spinner';
import { cn } from '@soba/ui/lib/utils';

import { useImageSource } from './use-image-source.ts';

interface FullViewPictureProps {
  // Undefined until the board has a picture of the page.
  readonly image: Blob | undefined;
  // The page itself is there.
  readonly isLive: boolean;
  readonly maxPageWidth: number | undefined;
}

// Fills the window at once, while the page behind it loads. It stays for a moment over the new page, which the
// browser still paints.
export function FullViewPicture(props: FullViewPictureProps): JSX.Element {
  const { image, isLive, maxPageWidth } = props;
  const picture = useImageSource(image);

  return (
    <>
      {image !== undefined && (
        <div
          className={cn(
            'pointer-events-none absolute inset-0 flex items-start justify-center overflow-hidden bg-background',
            { 'invisible transition-visibility duration-200': isLive },
          )}
        >
          <img
            alt=""
            className="h-auto w-full"
            decoding="sync"
            draggable={false}
            ref={picture}
            style={{ maxWidth: maxPageWidth }}
          />
        </div>
      )}

      <output className="pointer-events-none absolute inset-x-0 bottom-6 flex justify-center">
        {!isLive && (
          <span className="flex items-center gap-2 rounded-full bg-popover px-3 py-1.5 text-xs text-muted-foreground shadow-raised">
            <Spinner className="size-3.5" />
            Loading the live page
          </span>
        )}
      </output>
    </>
  );
}
