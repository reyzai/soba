import { expect, it } from 'vitest';

import { config } from './config.ts';
import { placeFlow } from './place-flow.ts';

const [VIEWPORT] = config.viewports;

const STEPS = [
  { action: 'Continue', from: 'start', to: 'code' },
  { action: 'Enter the code', from: 'code', to: 'overview' },
  { action: 'Wrong code', from: 'code', to: 'code-wrong' },
  { action: 'Resend', from: 'code-wrong', to: 'code' },
];

function findRect(state: string): { readonly x: number; readonly y: number } {
  const rect = placeFlow(STEPS, VIEWPORT).get(state);

  if (rect === undefined) {
    throw new Error(`The flow has no place for ${state}.`);
  }

  return rect;
}

it('puts the main way in one row, from left to right', () => {
  const [start, code, overview] = [findRect('start'), findRect('code'), findRect('overview')];

  expect(start.x).toBeLessThan(code.x);
  expect(code.x).toBeLessThan(overview.x);
  expect(new Set([start.y, code.y, overview.y]).size).toBe(1);
});

it('puts a branch below the main way, in the same column', () => {
  const [overview, wrong] = [findRect('overview'), findRect('code-wrong')];

  expect(wrong.x).toBe(overview.x);
  expect(wrong.y).toBeGreaterThan(overview.y);
});

it('gives a state one place, also after a step back to it', () => {
  const states = [...placeFlow(STEPS, VIEWPORT).keys()];

  expect(states).toStrictEqual(['start', 'code', 'overview', 'code-wrong']);
});
