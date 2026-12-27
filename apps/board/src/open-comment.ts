import type { Anchor, Point, Size } from '@soba/bridge';

import type { ThreadPlace } from './board-thread.ts';

import { dropDraft, hasDraft } from './drafts.ts';
import { ExternalStore, useExternalStore } from './external-store.ts';
import { isOverPopovers } from './layers.ts';

// The pin whose thread the server does not have yet, and its draft.
export const NEW_PIN = 'new';

// A pin with a thread has the ID of the thread.
export type PinName = `${number}` | typeof NEW_PIN;

export function toPinName(threadId: number): PinName {
  return `${threadId}`;
}

// A pin that a person placed and did not send yet.
export interface PinDraft {
  // Undefined until the page answers. Null at a point with no element.
  readonly element: Anchor | null | undefined;
  readonly page: Size;
  readonly place: ThreadPlace;
  readonly point: Point;
}

interface OpenComment {
  readonly newPin: PinDraft | null;
  readonly openPinName: PinName | null;
}

const store = new ExternalStore<OpenComment>({ newPin: null, openPinName: null });

export function useOpenComment<Value>(select: (state: OpenComment) => Value): Value {
  return useExternalStore(store, select);
}

export function readOpenComment(): OpenComment {
  return store.state;
}

export function openPin(name: PinName): void {
  store.update({ ...store.state, openPinName: name });
}

// A new pin with a text stays for its person to go on.
export function closePin(name: PinName): void {
  const { newPin, openPinName } = store.state;
  const isEmpty = name === NEW_PIN && !hasDraft([NEW_PIN]);

  if (isEmpty) {
    dropDraft(NEW_PIN);
  }

  store.update({
    newPin: isEmpty ? null : newPin,
    openPinName: openPinName === name ? null : openPinName,
  });
}

export function closeOpenPin(): void {
  const { openPinName } = store.state;

  if (openPinName !== null) {
    closePin(openPinName);
  }
}

export function changeOpenPin(name: PinName, isOpen: boolean, event: Event): void {
  if (isOpen) {
    openPin(name);
  } else if (!isOverPopovers(event)) {
    closePin(name);
  }
}

// There is one new pin. A press at another place moves it with its text.
export function placeNewPin(newPin: PinDraft): void {
  store.update({ newPin, openPinName: NEW_PIN });
}

export function setNewPinElement(element: Anchor | null): void {
  const { newPin } = store.state;

  if (newPin !== null) {
    store.update({ ...store.state, newPin: { ...newPin, element } });
  }
}

export function dropNewPin(): void {
  dropDraft(NEW_PIN);
  closePin(NEW_PIN);
}

// The thread of the new pin takes its place, and stays open.
export function finishNewPin(threadId: number): void {
  const { openPinName } = store.state;

  dropDraft(NEW_PIN);

  store.update({
    newPin: null,
    openPinName: openPinName === NEW_PIN ? toPinName(threadId) : openPinName,
  });
}
