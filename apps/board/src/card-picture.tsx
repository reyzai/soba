import type { Point } from '@soba/bridge';
import type { JSX } from 'react';

import { cn } from '@soba/ui/lib/utils';

import { toPagePoint } from './page-point.ts';
import { pictures } from './pictures.ts';
import { useImageSource } from './use-image-source.ts';

interface CardPictureProps {
  readonly image: Blob;
  // The pages have the pointer now, so a press is for the page.
  readonly isInteractive: boolean;
  // The page itself is there.
  readonly isLive: boolean;
  readonly name: string;
  // The point is null for a press of the keyboard.
  readonly onPress: (point: Point | null) => void;
  readonly onScroll: () => void;
  readonly pageId: string;
}

// The picture in the place of a page. It stays for a moment over a new page, which the browser still paints.
export function CardPicture(props: CardPictureProps): JSX.Element {
  const { image, isInteractive, isLive, name, onPress, onScroll, pageId } = props;
  const picture = useImageSource(image);

  return (
    // A drag and a scroll on the picture are for the page, so they do not move the canvas.
    <button
      aria-label={`Use ${name}`}
      className={cn(
        'nopan nowheel absolute inset-0 flex cursor-default items-start overflow-hidden bg-card',
        {
          // Only on the way out. On the way in, a transition would leave the card empty for its first frame.
          'pointer-events-none invisible transition-visibility duration-200': isLive,
        },
      )}
      onClick={(event) => {
        onPress(event.detail === 0 ? null : toPagePoint(event));
      }}
      onDoubleClick={(event) => {
        // Two presses are for the page, and the canvas would show the card alone.
        event.stopPropagation();
      }}
      onWheel={onScroll}
      tabIndex={isInteractive ? undefined : -1}
      type="button"
    >
      {/* An old picture can have another height than the card, so it keeps its own and starts at the top. The
          browser drops the pixels of a hidden picture, so it reads them again before it paints. */}
      <img
        alt=""
        className="h-auto w-full"
        decoding="sync"
        draggable={false}
        onError={() => {
          pictures.drop(pageId);
        }}
        onLoad={({ currentTarget: { naturalHeight: height, naturalWidth: width } }) => {
          pictures.markDrawn(pageId, image, { height, width });
        }}
        ref={picture}
      />
    </button>
  );
}
