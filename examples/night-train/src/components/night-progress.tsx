import type { JSX } from 'react';

import type { NightStop } from '#src/journeys.ts';

import { measureNight } from '#src/format.ts';
import { translate } from '#src/messages.ts';

import { NightLine } from './night-line.tsx';
import { NightTimetable } from './night-timetable.tsx';

interface NightProgressProps {
  readonly now: string;
  readonly stops: readonly NightStop[];
}

/** Where the train is in its night. A phone lists only the stops that still come. */
export function NightProgress({ now, stops }: NightProgressProps): JSX.Element {
  const leavesAt = stops[0]?.time ?? '';
  const arrivesAt = stops.at(-1)?.time ?? '';

  const nextStops = stops.filter(
    ({ time }) => measureNight(leavesAt, time) > measureNight(leavesAt, now),
  );

  return (
    <>
      <div className="hidden md:block">
        <NightTimetable now={now} stops={stops} />
      </div>

      <div className="flex flex-col gap-3 md:hidden">
        <NightLine
          arrivesAt={arrivesAt}
          leavesAt={leavesAt}
          now={now}
          stops={stops.slice(1, -1).map(({ time }) => time)}
        />

        <ul className="flex flex-col divide-y divide-line">
          {nextStops.map(({ city, time }) => (
            <li className="flex justify-between py-2.5 text-lg" key={city}>
              <span className="font-medium">{translate(city)}</span>
              <span className="tabular-nums">{time}</span>
            </li>
          ))}
        </ul>
      </div>
    </>
  );
}
