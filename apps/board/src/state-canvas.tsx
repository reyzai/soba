import type { JSX } from 'react';

import { cn } from '@soba/ui/lib/utils';
import { Background, BackgroundVariant, ReactFlow } from '@xyflow/react';

import type { Canvas } from './canvas.ts';
import type { View } from './view.ts';

import { CanvasCursors } from './canvas-cursors.tsx';
import { createCanvasEvents } from './canvas-events.ts';
import { CanvasPanel } from './canvas-panel.tsx';
import { EDGE_TYPES, NODE_TYPES } from './canvas-types.ts';
import { useCamera } from './use-camera.ts';
import { useCanvasActions } from './use-canvas-actions.ts';
import { useCanvasGraph } from './use-canvas-graph.ts';
import { useCanvasMode } from './use-canvas-mode.ts';
import { useCoverMode } from './use-cover-mode.ts';
import { useFullView } from './use-full-view.ts';
import { useGestureMarks } from './use-gesture-marks.ts';
import { usePagesInUse } from './use-pages-in-use.ts';
import { useSharedCanvas } from './use-shared-canvas.ts';
import { useSlides } from './use-slides.ts';
import { useStateLoads } from './use-state-loads.ts';
import { MAX_ZOOM, MIN_ZOOM } from './use-zoom.ts';
import { ZoomScope } from './zoom-scope.tsx';

// The Org chart's background: 2 px dots on a 22 px pitch.
const DOT_PITCH = 22;

interface StateCanvasProps {
  readonly canvas: Canvas;
  readonly view: View;
}

// The states of one screen or of one flow on a canvas, as in Figma, or one state side by side.
export function StateCanvas(props: StateCanvasProps): JSX.Element {
  const { canvas, view } = props;
  const { build, cards, name: canvasName } = canvas;
  const { locale, theme, viewport: size } = view;
  // A page takes a new size with no load.
  const loadKey = [build, theme, locale].join('|');
  const camera = useCamera(canvasName, size.preset.value);
  const { changeMode, mode, pointerMode, setIsHandHeld } = useCanvasMode();
  const slides = useSlides(cards);
  const pagesInUse = usePagesInUse({ canvas, slides, viewport: size.name });

  const loads = useStateLoads({
    ...pagesInUse,
    loadKey,
    states: cards,
    requestedCard: slides.requestedCard,
  });

  const { results, unloadedNames } = loads;
  const fullView = useFullView({ mode, results, slides });
  const { fullViewCard, slideNote } = fullView;
  const { markEnd, markStart } = useGestureMarks();
  const { coverTarget, startComment, startText } = useCoverMode({ changeMode, results });

  const { edges, nodes } = useCanvasGraph({
    canvas,
    coverTarget,
    fullView,
    loads,
    mode,
    slides,
    view,
  });

  const events = createCanvasEvents({ mode, showState: camera.showState });

  const runAction = useCanvasActions({
    changeMode,
    fullView,
    mode,
    setIsHandHeld,
    slides,
    startComment,
    startText,
    fitAll: camera.fitAll,
  });

  useSharedCanvas({
    canvas,
    changeMode,
    fullView,
    mode,
    slides,
    view,
    hasOpened: camera.hasOpened,
  });

  return (
    <ZoomScope>
      <ReactFlow
        className={cn('overflow-clip! bg-transparent', { 'opacity-0': !camera.hasOpened })}
        data-mode={pointerMode}
        deleteKeyCode={null}
        disableKeyboardA11y
        edges={edges}
        edgesFocusable={false}
        edgeTypes={EDGE_TYPES}
        elementsSelectable={false}
        maxZoom={MAX_ZOOM}
        minZoom={MIN_ZOOM}
        multiSelectionKeyCode={null}
        nodes={nodes}
        nodesConnectable={false}
        nodesDraggable={false}
        nodesFocusable={false}
        nodeTypes={NODE_TYPES}
        onBlur={events.handleBlur}
        onEdgeMouseEnter={events.handleEdgeMouseEnter}
        onEdgeMouseLeave={events.handleEdgeMouseLeave}
        onFocus={events.handleFocus}
        onMoveEnd={markEnd}
        onMoveStart={markStart}
        onNodeDoubleClick={events.handleNodeDoubleClick}
        onNodeMouseEnter={events.handleNodeMouseEnter}
        onNodeMouseLeave={events.handleNodeMouseLeave}
        panActivationKeyCode={null}
        panOnScroll
        panOnScrollSpeed={1}
        selectionKeyCode={null}
        zoomActivationKeyCode={null}
        zoomOnDoubleClick={false}
      >
        <Background
          bgColor="transparent"
          color="var(--border)"
          gap={DOT_PITCH}
          size={2}
          variant={BackgroundVariant.Dots}
        />

        <CanvasCursors canvas={canvasName} viewport={size.name} />

        <CanvasPanel
          fullViewCard={cards.find(({ name }) => name === fullViewCard)}
          mode={pointerMode}
          sideBySide={canvas.sideBySide}
          chosenCount={slides.chosenCount}
          slideNames={slides.names}
          slideNote={fullViewCard === null ? slideNote : null}
          slideTitle={fullView.slideTitle}
          unloadedCount={unloadedNames.size}
          onAction={runAction}
          onPresent={() => {
            fullView.startPresentation();
          }}
        />
      </ReactFlow>
    </ZoomScope>
  );
}
