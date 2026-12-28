import type { JSX, ReactNode } from 'react';

import { CoachSide } from './coach-side.tsx';

interface CoachRowProps {
  readonly children: ReactNode;
}

/** The side of a coach with its windows in a row. A phone shows the first window on it alone. */
export function CoachRow({ children }: CoachRowProps): JSX.Element {
  return (
    <div className="relative pt-14">
      <CoachSide />
      <ul className="relative flex flex-col gap-6 md:flex-row md:gap-4 xl:gap-5">{children}</ul>
    </div>
  );
}
