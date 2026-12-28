import type { JSX } from 'react';

import type { NightStop } from '#src/journeys.ts';

import { translate } from '#src/messages.ts';

interface StopListProps {
  readonly stops: readonly NightStop[];
}

/** The stops of a night along a line from the dusk to the dawn. */
export function StopList({ stops }: StopListProps): JSX.Element {
  return (
    <ol className="relative flex flex-col">
      <span
        aria-hidden="true"
        className="absolute inset-y-5 left-0 w-2 rounded-full bg-night-line-down"
      />

      {stops.map(({ city, time }, index) => {
        const isEnd = index === 0 || index === stops.length - 1;

        return (
          <li
            className={`relative flex items-baseline gap-5 py-2 pl-8 ${
              isEnd ? 'text-3xl font-semibold' : 'text-lg'
            }`}
            key={city}
          >
            <span className="absolute top-1/2 left-0.5 size-1 -translate-y-1/2 rounded-full bg-linen" />
            <span className="w-22 tabular-nums">{time}</span>
            <span>{translate(city)}</span>
          </li>
        );
      })}
    </ol>
  );
}
