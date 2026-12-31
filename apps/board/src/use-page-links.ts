import { useEffect, useEffectEvent } from 'react';

import type { Canvas } from './canvas.ts';
import type { PageMessageEvent } from './page-messages.ts';
import type { Screen } from './screens.ts';
import type { FullView } from './use-full-view.ts';
import type { Slides } from './use-slides.ts';

import { findLinkedState } from './find-linked-state.ts';
import { reportMissingPage } from './link-note.ts';
import { findOpenPage } from './open-page.ts';
import { toPlaceHref, visitPlace } from './place.ts';
import { saveFullViewCard } from './planned-full-view.ts';
import { room } from './room.ts';

interface PageLinksOptions {
  readonly canvas: Canvas;
  readonly fullView: Pick<FullView, 'isOn'>;
  readonly screens: readonly Screen[];
  readonly slides: Pick<Slides, 'showCard'>;
}

// Goes to the page that a link in a page names. In the full view, the next page fills the window too.
export function usePageLinks({ canvas, fullView, screens, slides }: PageLinksOptions): void {
  const followLink = useEffectEvent(({ frame, message }: PageMessageEvent) => {
    // A page behind the open one does nothing.
    if (message.type !== 'link' || findOpenPage()?.contains(frame) === false) {
      return;
    }

    const linked = findLinkedState(message.path, screens);

    if (linked === null) {
      reportMissingPage(message.path);

      return;
    }

    const card =
      canvas.sideBySide === null
        ? canvas.cards.find(
            ({ screen, state }) => screen === linked.screen && state === linked.state,
          )
        : undefined;

    room.stopFollow();

    if (fullView.isOn && card === undefined) {
      saveFullViewCard(linked);
    } else if (fullView.isOn && card !== undefined) {
      slides.showCard(card.name);
    }

    // The page of a card here opens on this canvas.
    const { addressFlow: flow, addressSelection: selection } = canvas;
    const canvasPlace = card === undefined ? { flow: null } : { flow, selection };

    visitPlace(toPlaceHref({ ...linked, ...canvasPlace, sideBySide: null }));
  });

  useEffect(() => {
    const untilUnmount = new AbortController();

    globalThis.addEventListener('page-message', followLink, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);
}
