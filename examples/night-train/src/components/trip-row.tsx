import type { JSX } from 'react';

import type { Trip } from '#src/trips.ts';

import { formatShortDay } from '#src/format.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

import { ArrowIcon } from './arrow-icon.tsx';
import { PageLink } from './page-link.tsx';
import { TrainWindow } from './train-window.tsx';

interface TripRowProps {
  readonly trip: Trip;
}

export function TripRow({ trip: { date, isPast, journey } }: TripRowProps): JSX.Element {
  const { arrivesAt, landscape, leavesAt, to, train } = journey;

  return (
    <li className="group relative flex items-center gap-5 md:flex-col md:items-stretch md:gap-4">
      <TrainWindow className="h-28 w-32 shrink-0 md:h-56 md:w-full xl:h-44">
        <Landscape name={landscape} />
      </TrainWindow>

      <div>
        <PageLink
          className="text-2xl font-semibold group-hover:underline after:absolute after:inset-0"
          page="ticket"
        >
          {translate(to)}
        </PageLink>

        <p className="text-quiet">
          {formatShortDay(date)}, {train}
        </p>

        <p className="flex items-center gap-1.5 text-quiet tabular-nums">
          {isPast ? (
            translate('tripsSlept')
          ) : (
            <>
              {leavesAt}
              <ArrowIcon className="h-2.5 w-4" />
              {arrivesAt}
            </>
          )}
        </p>
      </div>
    </li>
  );
}
