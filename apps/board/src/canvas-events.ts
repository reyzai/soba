import type { ReactFlowProps } from '@xyflow/react';

import type { MissingStateFlowNode } from './missing-state-node.tsx';
import type { StateFlowNode } from './state-node.tsx';
import type { StepFlowEdge } from './step-edge.tsx';
import type { Camera } from './use-camera.ts';
import type { CanvasMode } from './use-canvas-mode.ts';
import type { PointerRest } from './use-pointer-rest.ts';

import { clearHover, setFocusedCard, setHoveredCard, setHoveredStep } from './highlight.ts';
import { visitPlace } from './place.ts';

type CanvasProps = Required<ReactFlowProps<MissingStateFlowNode | StateFlowNode, StepFlowEdge>>;

interface CanvasEvents {
  readonly handleBlur: CanvasProps['onBlur'];
  readonly handleEdgeMouseEnter: CanvasProps['onEdgeMouseEnter'];
  readonly handleEdgeMouseLeave: CanvasProps['onEdgeMouseLeave'];
  readonly handleFocus: CanvasProps['onFocus'];
  readonly handleNodeDoubleClick: CanvasProps['onNodeDoubleClick'];
  readonly handleNodeMouseEnter: CanvasProps['onNodeMouseEnter'];
  readonly handleNodeMouseLeave: CanvasProps['onNodeMouseLeave'];
}

interface CanvasEventsOptions extends Pick<Camera, 'showState'> {
  readonly mode: CanvasMode;
  readonly pointerRest: PointerRest;
}

// What the pointer and the focus do to the cards and to the steps between them.
export function createCanvasEvents(options: CanvasEventsOptions): CanvasEvents {
  const { mode, pointerRest, showState } = options;

  return {
    handleBlur(): void {
      setFocusedCard(null);
    },
    handleEdgeMouseEnter(_event, step): void {
      setHoveredStep(step);
    },
    handleEdgeMouseLeave: clearHover,
    handleFocus({ target }): void {
      const name = target.closest<HTMLElement>('[data-card-name]')?.dataset['cardName'];

      if (name !== undefined && target.matches(':focus-visible')) {
        showState(name);
        setFocusedCard(name);
      }
    },
    handleNodeDoubleClick({ currentTarget, target }, node): void {
      // React sends the events of an open thread here too, and the thread stands in a portal.
      const isOnCard = target instanceof Node && currentTarget.contains(target);

      // Two presses are two pins, or a text and the end of its editor.
      if (node.type === 'state' && isOnCard && mode !== 'comment' && mode !== 'text') {
        const { href } = node.data;

        if (href !== undefined) {
          visitPlace(href);
        }
      }
    },
    handleNodeMouseEnter(_event, { id, type }): void {
      setHoveredCard(id);

      // In the Hand mode, no press reaches a page.
      if (type === 'state' && mode !== 'hand') {
        pointerRest.enter(id);
      }
    },
    handleNodeMouseLeave(): void {
      clearHover();
      pointerRest.leave();
    },
  };
}
