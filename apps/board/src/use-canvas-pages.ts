import type { Canvas } from './canvas.ts';
import type { CardPlaces } from './place-cards.ts';
import type { ShownPicture } from './use-card-pictures.ts';
import type { Slides } from './use-slides.ts';
import type { ShownLoads } from './use-state-loads.ts';
import type { View } from './view.ts';

import { useCardPictures } from './use-card-pictures.ts';
import { useCardPlaces } from './use-card-places.ts';
import { usePagesInUse } from './use-pages-in-use.ts';
import { usePainter } from './use-painter.ts';
import { useStateLoads } from './use-state-loads.ts';

interface CanvasPagesOptions {
  readonly canvas: Canvas;
  readonly slides: Slides;
  readonly view: View;
}

export interface CanvasPages {
  readonly loads: ShownLoads;
  // By the name of the card.
  readonly pictures: ReadonlyMap<string, ShownPicture>;
  readonly places: CardPlaces;
  // The cards that show their page or a picture of it.
  readonly readyNames: ReadonlySet<string>;
}

// The place of each card, and the page or the picture in it.
export function useCanvasPages({ canvas, slides, view }: CanvasPagesOptions): CanvasPages {
  const { build, cards } = canvas;
  const { locale, theme, viewport } = view;
  const { readPageSize, ...places } = useCardPlaces(canvas, view);
  const pagesInUse = usePagesInUse({ canvas, slides, viewport: viewport.name });
  const pictures = useCardPictures({ build, cards, readPageSize });

  const paintedCards = usePainter({ canvas, shownPictures: pictures });

  const loads = useStateLoads({
    ...pagesInUse,
    // A page takes a new size with no load.
    loadKey: [build, theme, locale].join('|'),
    paintedCards,
    pictures,
    requestedCard: slides.requestedCard,
    states: cards,
  });

  const readyNames = new Set(
    cards.flatMap(({ name }) =>
      loads.results.has(name) || pictures.get(name)?.image !== undefined ? [name] : [],
    ),
  );

  return { loads, pictures, places, readyNames };
}
