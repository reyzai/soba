import type { JSX } from 'react';

import { formatShortDay } from '#src/format.ts';
import { ARRIVAL_DAY } from '#src/journeys.ts';

interface ArrivalStampProps {
  readonly city: string;
  readonly time: string;
}

/** The round stamp that the attendant puts on a ticket at the end of the journey. */
export function ArrivalStamp({ city, time }: ArrivalStampProps): JSX.Element {
  return (
    <div className="size-34 -rotate-12 rounded-full border-4 border-signal p-1 text-signal xl:size-40">
      <p className="flex size-full flex-col items-center justify-center rounded-full border-2 border-current text-center font-semibold tabular-nums">
        <span className="text-sm leading-tight xl:text-lg ja:text-xs ja:xl:text-sm">{city}</span>

        <span className="my-1 w-full border-y-2 border-current text-3xl leading-tight tracking-tight xl:text-4xl">
          {time}
        </span>

        <span className="text-xs leading-tight xl:text-sm">{formatShortDay(ARRIVAL_DAY)}</span>
      </p>
    </div>
  );
}
