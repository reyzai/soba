import type { AnchorPoint } from '@soba/bridge';
import type { Node, NodeProps } from '@xyflow/react';
import type { JSX } from 'react';

import { Frame, FramePanel } from '@soba/ui/components/ui/frame';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { cn } from '@soba/ui/lib/utils';
import { memo, useEffect, useState } from 'react';

import type { CardHeaderProps } from './card-header.tsx';
import type { LoadResult, PictureState, StateLoads } from './load-states.ts';
import type { CanvasMode } from './use-canvas-mode.ts';
import type { SideBySide } from './view.ts';

import { useBoard } from './board-context.ts';
import { CanvasNote } from './canvas-note.tsx';
import { CardChangeBadge } from './card-change-badge.tsx';
import { CardHeader } from './card-header.tsx';
import { CardOverlays } from './card-overlays.tsx';
import { MirrorBadge } from './mirror-badge.tsx';
import { PageCursors } from './page-cursors.tsx';
import { sendMode } from './page-messages.ts';
import { PagePlaceholder } from './page-placeholder.tsx';
import { PressErrorMark } from './press-error-mark.tsx';
import { SizableCard } from './sizable-card.tsx';
import { StepHandles } from './step-handles.tsx';
import { StoryError } from './story-error.tsx';
import { usePageMirror } from './use-page-mirror.ts';

interface StateNodeData extends Record<string, unknown>, Omit<CardHeaderProps, 'children'> {
  readonly canvasName: string;
  // Set while one state stands side by side.
  readonly sideBySide: SideBySide | null;
  // A new key gives the state a new frame. A second load of a frame adds a step to the Back button.
  readonly frameKey: string;
  // The page keeps this width in the full view. Undefined for the page of a desktop, which fills the window.
  readonly maxPageWidth: number | undefined;
  readonly mode: CanvasMode;
  // The keyboard places the next comment or finds the next text on this page.
  readonly isCoverTarget: boolean;
  readonly isFullView: boolean;
  // The picked card has handles that change the size of its page.
  readonly isResizable: boolean;
  // The board holds only so many pages, so this one waits for its turn.
  readonly isUnloaded: boolean;
  readonly onWake: StateLoads['wake'];
  // Undefined until the board has a picture of the page.
  readonly pictureImage: Blob | undefined;
  readonly pictureKey: string;
  readonly picturePageId: string;
  readonly picturePoints: readonly AnchorPoint[] | undefined;
  readonly pictureState: PictureState;
  // Undefined while the page is not here.
  readonly result: LoadResult | undefined;
  readonly setFrame: (frameKey: string, frame: HTMLIFrameElement | null) => void;
  // Says which page comes next in the full view, while it loads.
  readonly slideNote: string | null;
}

// All that a frame may do without a sandbox, but not to show its page in place of the board. Storybook sends each
// link of a story to the parent.
const PAGE_SANDBOX =
  'allow-downloads allow-forms allow-modals allow-orientation-lock allow-pointer-lock allow-popups allow-popups-to-escape-sandbox allow-presentation allow-same-origin allow-scripts';

export type StateFlowNode = Node<StateNodeData, 'state'>;

function hasRightPicture({ pictureImage, pictureState }: StateNodeData): boolean {
  return pictureImage !== undefined && pictureState !== 'old';
}

function StateNodeCard({ data }: NodeProps<StateFlowNode>): JSX.Element {
  const {
    canvasName,
    card,
    sideBySide,
    frameKey,
    href,
    isCoverTarget,
    isFullView,
    isInFlow,
    isResizable,
    isUnloaded,
    maxPageWidth,
    mode,
  } = data;

  const { isInPresentation, onSideBySide, onFullView, onPresentationChange, result } = data;

  const { onWake, pictureImage, pictureKey, picturePageId, picturePoints } = data;
  const { pictureState, setFrame, slideNote } = data;

  const board = useBoard();
  const { hasComments } = board;
  const { name, view } = card;
  const page = { canvas: canvasName, card: name, viewport: board.view.viewport.name };
  const { error = null, pressError = null } = result ?? {};
  const isLive = result !== undefined;
  const isOld = pictureState === 'old';
  const isWaiting = !isLive && !isUnloaded;
  // The frame whose page a press on the picture woke. The page has a new frame after each unload.
  const [pressedFrameKey, setPressedFrameKey] = useState<string | null>(null);
  const isPageNeeded = pressedFrameKey === frameKey || !hasRightPicture(data);
  const isMirror = usePageMirror(page, result?.frame);
  const mirrorBadge = isMirror && <MirrorBadge />;

  const overlays = (
    <CardOverlays
      card={card}
      frame={result?.frame}
      isCoverTarget={isCoverTarget}
      isFullView={isFullView}
      mode={mode}
      picturePoints={picturePoints}
      sideBySide={sideBySide}
    />
  );

  useEffect(() => {
    if (result !== undefined) {
      sendMode(result.frame, { hasComments, mode });
    }
  }, [hasComments, mode, result]);

  return (
    <SizableCard
      card={card}
      hasHandles={isResizable && !isFullView && !['comment', 'text'].includes(mode)}
      isBusy={isWaiting && isPageNeeded}
    >
      {isInFlow && <StepHandles card={name} />}

      <CardHeader
        card={card}
        href={href}
        isInFlow={isInFlow}
        isInPresentation={isInPresentation}
        onSideBySide={onSideBySide}
        onFullView={onFullView}
        onPresentationChange={onPresentationChange}
      >
        {/* The card still shows the page as it was before the last change. */}
        {isWaiting && isOld && <Spinner className="size-3.5 shrink-0 text-muted-foreground" />}
        <CardChangeBadge card={card} />
        {pressError !== null && <PressErrorMark error={pressError} />}
        {mirrorBadge}
      </CardHeader>

      <Frame
        className="size-full"
        spacing="xs"
        variant={error === null ? 'default' : 'destructive'}
      >
        <FramePanel className="p-0">
          <div className="flex size-full justify-center open:bg-background not-data-loading:open:top-titlebar-row not-data-loading:open:h-auto data-loading:pointer-events-none data-loading:opacity-0">
            {/* While the canvas moves, each page keeps the layer it has, so nothing paints again. After
                that the browser paints it sharp at the new zoom. Safari gives the frame each turn of the
                wheel that its story does not use, and `nowheel` keeps it from the canvas. It also leaves a page
                white at times when the frame has no layer of its own, and `transform-gpu` gives it one. */}
            {/* oxlint-disable-next-line react/iframe-missing-sandbox -- the pages have an origin of their own, so a story with its scripts and its service worker cannot take the sandbox away. */}
            <iframe
              allow="clipboard-write"
              className={cn('nowheel size-full', {
                // Each layer takes memory, so an empty frame gets none.
                'transform-gpu in-data-moving:will-change-transform': isLive,
              })}
              key={frameKey}
              sandbox={PAGE_SANDBOX}
              ref={(frame) => {
                setFrame(frameKey, frame);
              }}
              style={{ colorScheme: view.theme, maxWidth: isFullView ? maxPageWidth : undefined }}
              tabIndex={
                mode === 'interact' && (isLive || pictureImage === undefined) ? undefined : -1
              }
              title={name}
            />

            {isFullView && (
              <div className="pointer-events-none absolute inset-0 flex justify-center">
                <PageCursors maxPageWidth={maxPageWidth} page={page} />

                <div
                  className="absolute inset-y-0 w-full"
                  style={{ '--zoom': 1, maxWidth: maxPageWidth }}
                >
                  {overlays}
                </div>

                <span className="absolute right-4 bottom-4 flex flex-col items-end gap-2">
                  <CanvasNote text={slideNote} />

                  <span className="rounded-full bg-toolbar shadow-raised backdrop-blur-xl empty:hidden">
                    {mirrorBadge}
                  </span>
                </span>
              </div>
            )}
          </div>

          <PagePlaceholder
            card={card}
            isFullView={isFullView}
            isInteractive={mode === 'interact'}
            isUnloaded={isUnloaded}
            onPress={() => {
              setPressedFrameKey(frameKey);
              onWake(name, 'press');
            }}
            picture={{
              image: pictureImage,
              key: pictureKey,
              pageId: picturePageId,
              state: pictureState,
            }}
            result={result}
            sideBySide={sideBySide}
          />

          {error !== null && <StoryError error={error} />}
        </FramePanel>
      </Frame>

      {/* A frame takes the wheel and the pointer. This cover gives them to the canvas in the Hand
          mode, and in each mode while the canvas moves. In the Comment and the Text mode, it stands under the
          cover that takes the presses. */}
      <div className="absolute inset-0 hidden cursor-grab active:cursor-grabbing in-data-moving:block in-data-[mode=comment]:block in-data-[mode=hand]:block in-data-[mode=text]:block" />
      {/* The page inside its card. A pin at the edge of the page stands over the card. */}
      {!isFullView && <div className="pointer-events-none absolute inset-1.25">{overlays}</div>}
    </SizableCard>
  );
}

function hasSameData(
  { data: before }: NodeProps<StateFlowNode>,
  { data: after }: NodeProps<StateFlowNode>,
): boolean {
  return Object.entries(after).every(([key, value]) => value === before[key]);
}

// React Flow gives a card new props with each change of the canvas, and most of them are about another card.
export const StateNode = memo(StateNodeCard, hasSameData);
