const COMMENT_KEY = 'comment';

// The thread that the address opens. Null for an address that names none.
export function readThreadInAddress(): number | null {
  const id = Number(new URLSearchParams(location.hash.slice(1)).get(COMMENT_KEY));

  return Number.isSafeInteger(id) && id > 0 ? id : null;
}

// The open place stays in the address until the board knows the place of the thread.
export function toThreadHash(threadId: number): string {
  const place = new URLSearchParams(location.hash.slice(1));

  place.set(COMMENT_KEY, String(threadId));

  return `#${place.toString()}`;
}

export function toHashWithoutThread(): string {
  const place = new URLSearchParams(location.hash.slice(1));

  place.delete(COMMENT_KEY);

  return `#${place.toString()}`;
}

export function visitThread(threadId: number): void {
  location.hash = toThreadHash(threadId);
}
