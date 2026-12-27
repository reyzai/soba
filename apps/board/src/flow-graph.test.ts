import type { XYPosition } from '@xyflow/react';

import { describe, expect, it } from 'vitest';

import type { FlowStep } from './flow.ts';

import { config } from './config.ts';
import { toStepEdges } from './flow-graph.ts';
import { FLOW_ROW_GAP, placeFlow } from './place-flow.ts';

const [VIEWPORT] = config.viewports;

function toSteps(...ways: readonly (readonly [from: string, to: string])[]): readonly FlowStep[] {
  return ways.map(([from, to]) => ({ action: `${from} to ${to}`, from, to }));
}

function readLabelPoints(steps: readonly FlowStep[]): ReadonlyMap<string, XYPosition> {
  return new Map(
    toStepEdges({ cards: [], steps }, placeFlow(steps, VIEWPORT)).map(
      ({ data, source, target }) => {
        const { x = 0, y = 0 } = data?.route.label ?? {};

        return [`${source} to ${target}`, { x, y }];
      },
    ),
  );
}

describe('An arrow over the cards of its row', () => {
  it.each([
    { name: 'goes back to a state on the left', way: ['c', 'a'] },
    { name: 'goes over a column', way: ['a', 'c'] },
  ] as const)('$name', ({ way }) => {
    const steps = toSteps(['a', 'b'], ['b', 'c'], way);
    const cards = placeFlow(steps, VIEWPORT);
    const label = readLabelPoints(steps).get(way.join(' to '));
    const { x: left = 0, y: top = 0 } = cards.get('a') ?? {};

    expect(label?.y).toBeLessThan(top);
    expect(label?.y).toBeGreaterThan(top - FLOW_ROW_GAP);
    expect(label?.x).toBeGreaterThan(left);
    expect(label?.x).toBeLessThan(cards.get('c')?.x ?? 0);
  });
});

describe('Each arrow has its text on a place of its own', () => {
  it.each([
    {
      name: 'when two ways meet in one state',
      steps: toSteps(['a', 'b'], ['a', 'c'], ['b', 'd'], ['c', 'd']),
    },
    {
      name: 'when two states each lead to the same two',
      steps: toSteps(['a', 'b'], ['a', 'c'], ['b', 'd'], ['b', 'e'], ['c', 'd'], ['c', 'e']),
    },
    {
      name: 'when one step goes over a column and another goes back over it',
      steps: toSteps(['a', 'b'], ['b', 'c'], ['a', 'c'], ['c', 'a']),
    },
  ])('$name', ({ steps }) => {
    const points = [...readLabelPoints(steps).values()].map(({ x, y }) => `${x},${y}`);

    expect(new Set(points).size).toBe(steps.length);
  });
});

it('says both actions on one arrow when two steps go between the same two states', () => {
  const steps = [
    { action: 'Accept', from: 'a', to: 'b' },
    { action: 'Skip', from: 'a', to: 'b' },
  ];

  const edges = toStepEdges({ cards: [], steps }, placeFlow(steps, VIEWPORT));

  expect(edges.map(({ ariaLabel }) => ariaLabel)).toStrictEqual(['Accept or Skip: from a to b']);
});
