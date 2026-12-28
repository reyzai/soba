import { useSyncExternalStore } from 'react';
import { z } from 'zod';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { readSavedChoice, saveChoice } from './saved-choice.ts';

const STORAGE_KEY = 'soba-sidebar-width';

export const DEFAULT_SIDEBAR_WIDTH_PX = 272;
export const MAX_SIDEBAR_WIDTH_PX = 416;
export const MIN_SIDEBAR_WIDTH_PX = 208;

// The list of the comments, and beside it a canvas with room for the toolbar and for the editor of a text.
const COMMENTS_AND_CANVAS_WIDTH_PX = 740;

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

function watchWindowSize(onChange: () => void): () => void {
  globalThis.addEventListener('resize', onChange);

  return () => {
    globalThis.removeEventListener('resize', onChange);
  };
}

// The widest sidebar that fits into the window. Zero when the window has no room for one beside the comments.
export function useMaxSidebarWidth(isCommentListOpen: boolean): number {
  return useSyncExternalStore(watchWindowSize, () => {
    if (!isCommentListOpen) {
      return MAX_SIDEBAR_WIDTH_PX;
    }

    const room = globalThis.innerWidth - COMMENTS_AND_CANVAS_WIDTH_PX;

    return room < MIN_SIDEBAR_WIDTH_PX ? 0 : clampSidebarWidth(room);
  });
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
