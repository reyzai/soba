import type { JSX } from 'react';

interface NewStateCountProps {
  readonly count: number | undefined;
}

// Nothing without a new state, because the board does not see a changed look of an old one.
export function NewStateCount({ count = 0 }: NewStateCountProps): JSX.Element | null {
  return count === 0 ? null : (
    <>
      <span className="shrink-0 tabular-nums">{count} new</span>
      <span aria-hidden>·</span>
    </>
  );
}
