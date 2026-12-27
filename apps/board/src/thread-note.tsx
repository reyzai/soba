import type { JSX } from 'react';

interface ThreadNoteProps {
  readonly children: string;
}

// Says why the pin of a thread cannot stand where it was.
export function ThreadNote({ children }: ThreadNoteProps): JSX.Element {
  return <p className="rounded-md bg-muted px-2 py-1.5 text-xs">{children}</p>;
}
