import type { JSX } from 'react';

// The person did not open this branch yet, as the dot of an unread message.
export function UnopenedDot(): JSX.Element {
  return (
    <span className="flex size-3.5 shrink-0 items-center justify-center">
      <span className="size-2 rounded-full bg-primary" />
      <span className="sr-only">Not opened yet</span>
    </span>
  );
}
