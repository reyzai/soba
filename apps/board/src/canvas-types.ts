import type { EdgeTypes, NodeTypes } from '@xyflow/react';

import { MissingStateNode } from './missing-state-node.tsx';
import { StateNode } from './state-node.tsx';
import { StepEdge } from './step-edge.tsx';

// Module scope: a new object on each render would mount every frame again.
export const NODE_TYPES = {
  'missing-state': MissingStateNode,
  state: StateNode,
} satisfies NodeTypes;

export const EDGE_TYPES = { step: StepEdge } satisfies EdgeTypes;
