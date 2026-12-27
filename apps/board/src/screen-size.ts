import type { Dimensions } from '@xyflow/react';

import { PAGE_LIMITS } from '@soba/config';

import { config } from './config.ts';

const { viewports } = config;

// The height of a page that says none, because its Storybook was built before the pages told their height. The
// grid has its columns for pages of this height before the pages are loaded.
export const LONG_PAGE_HEIGHT = 2600;

// The name of a configured size, then a free size, then the mark of the full height, such as `phone`,
// `tablet-900x1200` and `desktop-long`. Each part can stand alone. A board from before the free sizes reads
// only a configured size, alone or with the mark.
const SIZE_NAME = /^(?<preset>[a-z]+)?(?:-?(?<width>\d+)x(?<height>\d+))?(?<long>-long)?$/u;

type Preset = (typeof viewports)[number];

export interface ScreenSize extends Dimensions {
  // In the full view the page fills the window. Any other page keeps its width there.
  readonly fillsWindow: boolean;
  // A person gave the page this size with the handles of its card.
  readonly isFree: boolean;
  // Each card grows to the height of its page.
  readonly isFullHeight: boolean;
  // One size has one name, so two boards can compare the names.
  readonly name: string;
  // The configured size, or the one that the free size came from.
  readonly preset: Preset;
}

function clamp(value: number, [smallest, largest]: readonly [number, number]): number {
  return Math.round(Math.min(largest, Math.max(smallest, value)));
}

export function clampPageSize({ height, width }: Dimensions): Dimensions {
  return {
    height: clamp(height, PAGE_LIMITS.height),
    width: clamp(width, PAGE_LIMITS.width),
  };
}

function toScreenSize(from: Preset, page: Dimensions, isFullHeight: boolean): ScreenSize {
  const { height, width } = clampPageSize(page);
  const sameSize = viewports.find((one) => one.height === height && one.width === width);
  const preset = sameSize ?? from;
  const isFree = sameSize === undefined;

  return {
    fillsWindow: preset.fillsWindow && !isFree,
    height,
    isFree,
    isFullHeight,
    name: [preset.value, isFree && `${width}x${height}`, isFullHeight && 'long']
      .filter((part) => part !== false)
      .join('-'),
    preset,
    width,
  };
}

// Undefined for a text that names no size, such as one of a newer board.
export function parseSizeName(name: string): ScreenSize | undefined {
  const { height, long, preset: value, width } = SIZE_NAME.exec(name)?.groups ?? {};
  const preset = viewports.find((one) => one.value === value);

  if (preset === undefined && (value !== undefined || width === undefined)) {
    return undefined;
  }

  const from = preset ?? viewports[0];
  const page = width === undefined ? from : { height: Number(height), width: Number(width) };

  return toScreenSize(from, page, long !== undefined);
}

export function toPresetSize(preset: Preset, isFullHeight: boolean): ScreenSize {
  return toScreenSize(preset, preset, isFullHeight);
}

export function toFreeSize({ isFullHeight, preset }: ScreenSize, page: Dimensions): ScreenSize {
  return toScreenSize(preset, page, isFullHeight);
}

// The same size with the other height: that of the screen, or that of the content.
export function switchFullHeight(size: ScreenSize): ScreenSize {
  return toScreenSize(size.preset, size, !size.isFullHeight);
}

// At full height a page is as high as its content, so its size is only the width.
export function describeFreeSize({ height, width }: Dimensions, isFullHeight: boolean): string {
  return isFullHeight ? `${width} wide` : `${width} x ${height}`;
}

// The size as a person reads it, without the mark of the full height.
export function describeSize(size: ScreenSize): string {
  return size.isFree ? describeFreeSize(size, size.isFullHeight) : size.preset.label;
}
