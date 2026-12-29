import { ExternalStore, useExternalStore } from './external-store.ts';

// The button of the header, a key of the canvas and the menu bar of the Mac app open the same list.
const isOpen = new ExternalStore(false);

export function switchCommentList(): void {
  isOpen.update(!isOpen.state);
}

export function openCommentList(): void {
  isOpen.update(true);
}

export function closeCommentList(): void {
  isOpen.update(false);
}

export function useIsCommentListOpen(): boolean {
  return useExternalStore(isOpen, (state) => state);
}
