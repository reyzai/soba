import type { Rect } from '@xyflow/react';

import type { Canvas } from './canvas.ts';
import type { FlowStep } from './flow.ts';
import type { MissingStateFlowNode } from './missing-state-node.tsx';
import type { StepFlowEdge } from './step-edge.tsx';
import type { StepRoute } from './step-route.ts';

import { toStepRoutes } from './step-route.ts';

// The place of each state in the flow, by its ID.
type FlowRects = ReadonlyMap<string, Rect>;

interface Arrow {
  readonly action: string;
  readonly from: string;
  readonly isMain: boolean;
  readonly routes: readonly StepRoute[];
  readonly to: string;
}

// Texts that are nearer to each other than this would touch at the smallest zoom that shows them.
const SMALLEST_LABEL_DISTANCE = 160;

// The main way: the first step of the flow, and then the first step out of each state that it reaches.
function listMainSteps(steps: readonly FlowStep[]): ReadonlySet<FlowStep> {
  const mainSteps = new Set<FlowStep>();
  let [step] = steps;

  while (step !== undefined && !mainSteps.has(step)) {
    const { to } = step;

    mainSteps.add(step);
    step = steps.find(({ from }) => from === to);
  }

  return mainSteps;
}

// Two steps between the same two states share one arrow, which says both actions.
function toArrows(steps: readonly FlowStep[], rects: FlowRects): readonly Arrow[] {
  const mainSteps = listMainSteps(steps);
  const byWay = Map.groupBy(steps, ({ from, to }) => JSON.stringify([from, to]));

  return [...byWay.values()].flatMap((sameSteps) => {
    const [{ from, to } = { from: '', to: '' }] = sameSteps;
    const [fromRect, toRect] = [rects.get(from), rects.get(to)];

    return fromRect === undefined || toRect === undefined
      ? []
      : [
          {
            action: sameSteps.map(({ action }) => action).join(' or '),
            from,
            isMain: sameSteps.some((step) => mainSteps.has(step)),
            routes: toStepRoutes(fromRect, toRect),
            to,
          },
        ];
  });
}

function hasOverlappingLabel({ label: one }: StepRoute, { label: other }: StepRoute): boolean {
  return (
    Math.abs(one.y - other.y) < SMALLEST_LABEL_DISTANCE &&
    Math.abs(one.x - other.x) < Math.min(one.width, other.width)
  );
}

// The arrows of the flow. Each one takes the first of its ways whose text has a free place.
export function toStepEdges(
  { cards, steps }: Pick<Canvas, 'cards' | 'steps'>,
  rects: FlowRects,
): StepFlowEdge[] {
  const cardNames = new Map(cards.map(({ id, name }) => [id, name]));
  const takenRoutes: StepRoute[] = [];

  return toArrows(steps, rects).flatMap(({ action, from, isMain, routes, to }) => {
    const route =
      routes.find((one) => !takenRoutes.some((taken) => hasOverlappingLabel(one, taken))) ??
      routes[0];

    if (route === undefined) {
      return [];
    }

    takenRoutes.push(route);

    const source = cardNames.get(from) ?? from;
    const target = cardNames.get(to) ?? to;

    return [
      {
        ariaLabel: `${action}: from ${source} to ${target}`,
        data: { action, isMain, route },
        id: JSON.stringify([from, to]),
        source,
        target,
        type: 'step',
      },
    ];
  });
}

// The places in the flow of the states that no story has.
export function toMissingStateNodes(
  { missingStates }: Pick<Canvas, 'missingStates'>,
  rects: FlowRects,
): MissingStateFlowNode[] {
  return missingStates.map((id) => {
    const { height = 0, width = 0, x = 0, y = 0 } = rects.get(id) ?? {};

    return {
      data: { id },
      height,
      id,
      measured: { height, width },
      position: { x, y },
      type: 'missing-state',
      width,
    };
  });
}
