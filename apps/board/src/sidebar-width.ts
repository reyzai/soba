import { z } from 'zod';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { readSavedChoice, saveChoice } from './saved-choice.ts';

const STORAGE_KEY = 'soba-sidebar-width';

export const DEFAULT_SIDEBAR_WIDTH_PX = 272;
export const MAX_SIDEBAR_WIDTH_PX = 416;
export const MIN_SIDEBAR_WIDTH_PX = 208;

const SAVED_SIDEBAR_WIDTH = z.int().min(MIN_SIDEBAR_WIDTH_PX).max(MAX_SIDEBAR_WIDTH_PX);

// A pointer stands between two pixels at times, so the width is rounded too.
export function clampSidebarWidth(width: number): number {
  return Math.round(Math.min(MAX_SIDEBAR_WIDTH_PX, Math.max(MIN_SIDEBAR_WIDTH_PX, width)));
}

function readSidebarWidth(): number {
  return readSavedChoice(SAVED_SIDEBAR_WIDTH, STORAGE_KEY) ?? DEFAULT_SIDEBAR_WIDTH_PX;
}

const sidebarWidth = new ExternalStore(readSidebarWidth());

export function useSidebarWidth(): number {
  return useExternalStore(sidebarWidth, (width) => width);
}

// The width on the way of a drag. It is not saved yet.
export function showSidebarWidth(width: number): void {
  sidebarWidth.update(width);
}

export function saveSidebarWidth(width: number): void {
  saveChoice(STORAGE_KEY, JSON.stringify(width));
  sidebarWidth.update(width);
}

export function resetSidebarWidth(): void {
  saveSidebarWidth(DEFAULT_SIDEBAR_WIDTH_PX);
}
