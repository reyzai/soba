import type { JSX } from 'react';

interface BlindProps {
  /** The part of the window that the blind covers, in percent. */
  readonly closedPercent: number;
}

/** The pleated blind of a window, with its bar and its handle. */
export function Blind({ closedPercent }: BlindProps): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="absolute inset-x-0 top-0 bg-blind"
      style={{ height: `${closedPercent}%` }}
    >
      <div className="absolute inset-x-0 bottom-0 flex h-4 items-center justify-center bg-blind-bar">
        <span className="h-1.5 w-12 rounded-full bg-blind-fold" />
      </div>
    </div>
  );
}
