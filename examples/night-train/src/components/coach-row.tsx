import type { JSX, ReactNode } from 'react';

import { CoachSide } from './coach-side.tsx';

const COLUMNS = { 4: 'md:max-xl:grid-cols-4', 6: 'md:max-xl:grid-cols-6' };

interface CoachRowProps {
  readonly children: ReactNode;
  readonly smallWindows: keyof typeof COLUMNS;
}

/**
 * The side of a coach with its windows in a row. A phone shows the open window on it alone.
 * A tablet has two coaches: one for the open window, and one for the small windows.
 */
export function CoachRow({ children, smallWindows }: CoachRowProps): JSX.Element {
  return (
    <div className="relative pt-14">
      <CoachSide className="h-103 md:h-117 xl:h-151" />

      <ul
        className={`relative flex flex-col gap-6 md:max-xl:grid md:max-xl:gap-x-4 md:max-xl:gap-y-10 xl:flex-row xl:gap-5 ${COLUMNS[smallWindows]}`}
      >
        <li aria-hidden="true" className="absolute inset-x-0 row-start-2 hidden md:max-xl:block">
          <CoachSide className="h-85" />
        </li>

        {children}
      </ul>
    </div>
  );
}
