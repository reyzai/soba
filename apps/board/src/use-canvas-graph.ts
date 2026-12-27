import type { MissingStateFlowNode } from './missing-state-node.tsx';
import type { StateFlowNode } from './state-node.tsx';
import type { StepFlowEdge } from './step-edge.tsx';
import type { StateNodesOptions } from './use-state-nodes.ts';
import type { View } from './view.ts';

import { toMissingStateNodes, toStepEdges } from './flow-graph.ts';
import { useCardPlaces } from './use-card-places.ts';
import { useStateNodes } from './use-state-nodes.ts';

interface CanvasGraphOptions extends Omit<StateNodesOptions, 'rects'> {
  readonly view: View;
}

interface CanvasGraph {
  readonly edges: StepFlowEdge[];
  readonly nodes: (MissingStateFlowNode | StateFlowNode)[];
}

// The cards and the arrows between them, as React Flow takes them.
export function useCanvasGraph({ view, ...options }: CanvasGraphOptions): CanvasGraph {
  const { canvas } = options;
  const places = useCardPlaces(canvas, view);
  const stateNodes = useStateNodes({ ...options, rects: places.cards });

  return {
    edges: toStepEdges(canvas, places.flow),
    nodes: [...stateNodes, ...toMissingStateNodes(canvas, places.flow)],
  };
}
