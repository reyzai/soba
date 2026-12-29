import type { JSX } from 'react';

import { Skeleton } from '@soba/ui/components/ui/skeleton';
import { cn } from '@soba/ui/lib/utils';

import type { CanvasCard } from './canvas.ts';
import type { LoadResult } from './load-states.ts';
import type { ShownPicture } from './use-card-pictures.ts';
import type { SideBySide } from './view.ts';

import { CardPicture } from './card-picture.tsx';
import { useKeptPress } from './use-kept-press.ts';
import { usePictureRequest } from './use-picture-request.ts';

interface PagePlaceholderProps {
  readonly card: CanvasCard;
  readonly isFullView: boolean;
  // The pages have the pointer now.
  readonly isInteractive: boolean;
  // The board holds only so many pages, so this one waits for its turn.
  readonly isUnloaded: boolean;
  // The person pressed the picture, so the page has to load.
  readonly onPress: () => void;
  // The person scrolled on the picture, so the page has to load too.
  readonly onScroll: () => void;
  readonly picture: Pick<ShownPicture, 'image' | 'key' | 'pageId' | 'state'>;
  // Undefined while the page is not here.
  readonly result: LoadResult | undefined;
  readonly sideBySide: SideBySide | null;
}

// What a card shows while it has no page: the picture of the page, or a skeleton until there is one.
export function PagePlaceholder(props: PagePlaceholderProps): JSX.Element | null {
  const { card, isFullView, isInteractive, isUnloaded, picture, result, sideBySide } = props;
  const { image, pageId } = picture;
  const { name } = card;
  const pressPicture = useKeptPress(result, props.onPress);

  usePictureRequest({ card, isFullView, picture, result, sideBySide });

  // No new page comes that would take the place of an old picture.
  if (image !== undefined && !isUnloaded) {
    return isFullView ? null : (
      <CardPicture
        image={image}
        isInteractive={isInteractive}
        isLive={result !== undefined}
        name={name}
        onPress={pressPicture}
        onScroll={props.onScroll}
        pageId={pageId}
      />
    );
  }

  return result === undefined ? (
    <div className="absolute inset-0 bg-card">
      <Skeleton
        className={cn('size-full rounded-none', { 'motion-safe:animate-none': isUnloaded })}
      />
    </div>
  ) : null;
}
