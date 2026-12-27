import type { FoundText } from '@soba/bridge';
import type { MessageAddress } from '@soba/bridge/message-texts';

import type { TextChange } from './page-edits.ts';

import { ExternalStore, useExternalStore } from './external-store.ts';
import { isSameMessage, toPlaceName } from './page-edits.ts';

// The text in the editor, and the card whose page shows it.
export interface OpenText {
  readonly card: string;
  readonly found: FoundText;
}

// What this person wrote and did not save.
export interface UnsavedText extends TextChange {
  // The text of the board when the person started. Another one now is of a teammate.
  readonly base: string;
}

interface TextEditing {
  // The drafts by place. They outlive the editor and a lost lock.
  readonly drafts: ReadonlyMap<string, UnsavedText>;
  // The code of the editor did not load. A new version of the board replaces the files of the earlier one.
  readonly hasEditorFailed: boolean;
  readonly openText: OpenText | null;
}

const store = new ExternalStore<TextEditing>({
  drafts: new Map(),
  hasEditorFailed: false,
  openText: null,
});

export function useTextEditing<Value>(select: (state: TextEditing) => Value): Value {
  return useExternalStore(store, select);
}

// How many texts wait in a closed editor.
export function useHiddenDraftCount(): number {
  return useTextEditing(
    ({ drafts, openText: open }) =>
      [...drafts.values()].filter((draft) => open === null || !isSameMessage(draft, open.found))
        .length,
  );
}

export function readOpenText(): OpenText | null {
  return store.state.openText;
}

export function openText(text: OpenText): void {
  if (store.state.hasEditorFailed) {
    return;
  }

  store.update({ ...store.state, openText: text });
}

export function closeText(): void {
  store.update({ ...store.state, openText: null });
}

export function markEditorFailed(): void {
  store.update({ ...store.state, hasEditorFailed: true, openText: null });
}

export function hasTextDraft(): boolean {
  return store.state.drafts.size > 0;
}

export function saveTextDraft(change: UnsavedText): void {
  const drafts = new Map(store.state.drafts).set(toPlaceName(change), change);

  store.update({ ...store.state, drafts });
}

export function dropTextDraft(name: string): void {
  const drafts = new Map([...store.state.drafts].filter(([other]) => other !== name));

  store.update({ ...store.state, drafts });
}

export function dropTextDrafts(message: MessageAddress): void {
  const drafts = new Map(
    [...store.state.drafts].filter(([, change]) => !isSameMessage(change, message)),
  );

  store.update({ ...store.state, drafts });
}
