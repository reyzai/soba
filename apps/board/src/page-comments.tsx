import type { AnchorPoint, NamedAnchor } from '@soba/bridge';
import type { JSX } from 'react';

import { useRef } from 'react';

import type { CanvasMode } from './use-canvas-mode.ts';
import type { SideBySide } from './view.ts';

import { useBoard } from './board-context.ts';
import { isOnCard } from './board-thread.ts';
import { NewPin } from './new-pin.tsx';
import { NEW_PIN, placeNewPin, toPinName, useOpenComment } from './open-comment.ts';
import { PageCover } from './page-cover.tsx';
import { sendToPage } from './page-messages.ts';
import { useSettings } from './settings.ts';
import { listThreadAnchors } from './thread-anchors.ts';
import { ThreadPin } from './thread-pin.tsx';
import { useThreads } from './threads.ts';
import { useNewPinElement } from './use-new-pin-element.ts';
import { usePageAnchors } from './use-page-anchors.ts';

interface PageCommentsProps {
  readonly card: string;
  // Side by side, a comment is only on the page with its own theme, language or size.
  readonly sideBySide: SideBySide | null;
  // Undefined while the page loads.
  readonly frame: HTMLIFrameElement | undefined;
  // The keyboard places the next comment on this page.
  readonly isCoverTarget: boolean;
  readonly isFullView: boolean;
  readonly mode: CanvasMode;
  // Undefined without a picture.
  readonly picturePoints: readonly AnchorPoint[] | undefined;
  readonly screen: string;
  readonly state: string;
}

// The comments on one page. While the page has the pointer, only an open thread shows.
export function PageComments(props: PageCommentsProps): JSX.Element {
  const { card, frame, isCoverTarget, isFullView, mode, picturePoints } = props;
  const { screen, sideBySide, state } = props;
  const { view } = useBoard();
  const areCommentsShown = useSettings((settings) => settings.areCommentsShown);
  const threads = useThreads();
  const newPin = useOpenComment((comment) => comment.newPin);
  const openPinName = useOpenComment((comment) => comment.openPinName);
  const cover = useRef<HTMLButtonElement>(null);
  const isCommenting = mode === 'comment';
  const areAllShown = isCommenting || (areCommentsShown && mode === 'hand' && !isFullView);

  const place = { screen, state, view };

  const shownThreads = [...threads.values()].filter(
    ({ id, place: writtenOn, status }) =>
      isOnCard(writtenOn, place, sideBySide) &&
      (toPinName(id) === openPinName || (areAllShown && status === 'open')),
  );

  const shownNewPin = newPin !== null && isOnCard(newPin.place, place, sideBySide) ? newPin : null;

  const anchors: readonly NamedAnchor[] = [
    ...listThreadAnchors(shownThreads),
    ...(shownNewPin?.element ? [{ ...shownNewPin.element, name: NEW_PIN }] : []),
  ];

  const isOpenHere = shownThreads.some(({ id }) => toPinName(id) === openPinName);

  const points = usePageAnchors({
    anchors,
    frame,
    openPinName: isOpenHere ? openPinName : null,
    picturePoints,
  });

  useNewPinElement(frame, shownNewPin);

  return (
    <>
      {isCommenting && (
        <PageCover
          action="comment"
          isTarget={isCoverTarget}
          label={`Comment on ${sideBySide === null ? state : `${state}, ${card}`}`}
          ref={cover}
          onPlace={(point, page) => {
            placeNewPin({ element: undefined, page, place: { screen, state, view }, point });
          }}
          onScroll={
            isFullView && frame !== undefined
              ? (by, point): void => {
                  sendToPage(frame, { by, point, type: 'scroll' });
                }
              : undefined
          }
        />
      )}

      {shownThreads.map((thread) => {
        const name = toPinName(thread.id);
        const at = points.get(name);

        // A dialog or the end of a scrolled list hides an element, and its pin with it.
        return (
          (at?.isSeen !== false || name === openPinName) && (
            <ThreadPin at={at} cover={cover} isFullView={isFullView} key={name} thread={thread} />
          )
        );
      })}

      {shownNewPin && (
        <NewPin at={points.get(NEW_PIN)} cover={cover} isFullView={isFullView} pin={shownNewPin} />
      )}
    </>
  );
}
