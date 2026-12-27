import type { BoardThread } from './board-thread.ts';

import { ExternalStore, useExternalStore } from './external-store.ts';

export function toReplyDraftName(threadId: number): string {
  return `reply-${threadId}`;
}

export function toEditDraftName(commentId: number): string {
  return `edit-${commentId}`;
}

// The drafts that a thread can have: a reply, and an edit of each of its comments.
export function listDraftNames({ comments, id }: Pick<BoardThread, 'comments' | 'id'>): string[] {
  return [toReplyDraftName(id), ...comments.map((comment) => toEditDraftName(comment.id))];
}

export interface Draft {
  // Why the last send failed.
  readonly error: string | null;
  // No form holds the text any more.
  readonly isThreadDeleted: boolean;
  readonly isSending: boolean;
  // The same one on each try, so the server takes the text once.
  readonly requestId: string;
  readonly text: string;
}

// The texts that the server does not have yet, by name. They outlive their forms, so a lost connection,
// a failed send or a closed thread takes none of them.
const store = new ExternalStore<ReadonlyMap<string, Draft>>(new Map());

// Another text is another request.
export function saveDraft(name: string, text: string): Draft {
  const before = store.state.get(name);

  const draft = {
    error: null,
    isSending: false,
    isThreadDeleted: false,
    requestId: before?.text === text ? before.requestId : crypto.randomUUID(),
    text,
  };

  store.update(new Map(store.state).set(name, draft));

  return draft;
}

// Changes nothing once the draft is gone.
export function changeDraft(name: string, change: Partial<Draft>): void {
  const draft = store.state.get(name);

  if (draft !== undefined) {
    store.update(new Map(store.state).set(name, { ...draft, ...change }));
  }
}

export function dropDraft(name: string): void {
  if (store.state.has(name)) {
    store.update(new Map([...store.state].filter(([other]) => other !== name)));
  }
}

export function readDraft(name: string): Draft | undefined {
  return store.state.get(name);
}

export function useDraft(name: string): Draft | undefined {
  return useExternalStore(store, (drafts) => drafts.get(name));
}

function hasText({ text }: Draft): boolean {
  return text.trim() !== '';
}

// Whether one of the drafts has a text. Without names it asks about all of them.
export function hasDraft(names: Iterable<string> = store.state.keys()): boolean {
  return [...names].some((name) => {
    const draft = readDraft(name);

    return draft !== undefined && hasText(draft);
  });
}

export function useHasDraft(): boolean {
  return useExternalStore(store, () => hasDraft());
}

// The first text that lost its thread. One that is on its way can still arrive.
export function useDeletedThreadDraftName(): string | undefined {
  return useExternalStore(
    store,
    (drafts) =>
      [...drafts].find(
        ([, draft]) => draft.isThreadDeleted && !draft.isSending && hasText(draft),
      )?.[0],
  );
}
