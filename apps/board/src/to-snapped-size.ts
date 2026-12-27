import type { Dimensions } from '@xyflow/react';

import { config } from './config.ts';

const { viewports } = config;

function findSnapPoint(length: number, points: readonly number[], distance: number): number {
  return points.find((point) => Math.abs(point - length) <= distance) ?? length;
}

// Takes a configured width or height when the page comes nearer to it than `distance`.
export function toSnappedSize({ height, width }: Dimensions, distance: number): Dimensions {
  const heights = viewports.map((viewport) => viewport.height);
  const widths = viewports.map((viewport) => viewport.width);

  return {
    height: findSnapPoint(height, heights, distance),
    width: findSnapPoint(width, widths, distance),
  };
}
