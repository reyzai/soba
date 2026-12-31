import type { JSX } from 'react';

import { cn } from '@soba/ui/lib/utils';
import { Background, BackgroundVariant, ReactFlow } from '@xyflow/react';

import type { Canvas } from './canvas.ts';
import type { Screen } from './screens.ts';
import type { View } from './view.ts';

import { CanvasCursors } from './canvas-cursors.tsx';
import { createCanvasEvents } from './canvas-events.ts';
import { CanvasPanel } from './canvas-panel.tsx';
import { EDGE_TYPES, NODE_TYPES } from './canvas-types.ts';
import { toPlaceHref, visitPlace } from './place.ts';
import { useCamera } from './use-camera.ts';
import { useCanvasActions } from './use-canvas-actions.ts';
import { useCanvasGraph } from './use-canvas-graph.ts';
import { useCanvasMode } from './use-canvas-mode.ts';
import { useCanvasPages } from './use-canvas-pages.ts';
import { useCoverMode } from './use-cover-mode.ts';
import { useGestureMarks } from './use-gesture-marks.ts';
import { useLinkedFullView } from './use-linked-full-view.ts';
import { usePointerRest } from './use-pointer-rest.ts';
import { useSharedCanvas } from './use-shared-canvas.ts';
import { useSlides } from './use-slides.ts';
import { MAX_ZOOM, MIN_ZOOM } from './use-zoom.ts';
import { ZoomScope } from './zoom-scope.tsx';

// The Org chart's background: 2 px dots on a 22 px pitch.
const DOT_PITCH = 22;

// The settings name React Flow instead.
const PRO_OPTIONS = { hideAttribution: true };

interface StateCanvasProps {
  readonly canvas: Canvas;
  readonly screens: readonly Screen[];
  readonly view: View;
}

// The states of one screen, of one flow or of a selection on a canvas, as in Figma, or one state side by side.
export function StateCanvas(props: StateCanvasProps): JSX.Element {
  const { canvas, screens, view } = props;
  const { cards, name: canvasName } = canvas;
  const { viewport: size } = view;
  const camera = useCamera(canvasName, size.preset.value);
  const { changeMode, mode, pointerMode, setIsHandHeld } = useCanvasMode();
  const slides = useSlides(canvas);
  const pages = useCanvasPages({ canvas, slides, view });
  const { loads, readyNames } = pages;
  const { results, unloadedNames } = loads;
  const fullView = useLinkedFullView({ canvas, mode, readyNames, results, screens, slides });
  const { fullViewCard, slideNote } = fullView;
  const { markEnd, markStart } = useGestureMarks();

  const { coverTarget, startComment, startText } = useCoverMode({
    changeMode,
    readyNames,
    wake: loads.wake,
  });

  const { edges, nodes } = useCanvasGraph({
    canvas,
    coverTarget,
    fullView,
    mode,
    pages,
    slides,
  });

  const pointerRest = usePointerRest((name) => {
    loads.wake(name, 'point');
  });

  const events = createCanvasEvents({ mode, pointerRest, showState: camera.showState });

  function leaveSideBySide(): void {
    if (canvas.sideBySide !== null) {
      const { addressFlow: flow, addressSelection: selection, pickedState: state, screen } = canvas;

      visitPlace(toPlaceHref({ flow, screen, selection, sideBySide: null, state }));
    }
  }

  const runAction = useCanvasActions({
    changeMode,
    fullView,
    mode,
    setIsHandHeld,
    slides,
    startComment,
    startText,
    fitAll: camera.fitAll,
    onBack: leaveSideBySide,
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
        proOptions={PRO_OPTIONS}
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
