import type { MissingStateFlowNode } from './missing-state-node.tsx';
import type { StateFlowNode } from './state-node.tsx';
import type { StepFlowEdge } from './step-edge.tsx';
import type { StateNodesOptions } from './use-state-nodes.ts';

import { toMissingStateNodes, toStepEdges } from './flow-graph.ts';
import { useStateNodes } from './use-state-nodes.ts';

interface CanvasGraph {
  readonly edges: StepFlowEdge[];
  readonly nodes: (MissingStateFlowNode | StateFlowNode)[];
}

// The cards and the arrows between them, as React Flow takes them.
export function useCanvasGraph(options: StateNodesOptions): CanvasGraph {
  const { canvas, pages } = options;
  const { flow } = pages.places;
  const stateNodes = useStateNodes(options);

  return {
    edges: toStepEdges(canvas, flow),
    nodes: [...stateNodes, ...toMissingStateNodes(canvas, flow)],
  };
}
