import type { JSX } from 'react';

import type { NightStop } from '#src/journeys.ts';

import { measureNight } from '#src/format.ts';
import { translate } from '#src/messages.ts';

import { NightLine } from './night-line.tsx';

interface NightTimetableProps {
  readonly now?: string | undefined;
  readonly stops: readonly NightStop[];
}

const PERCENT = 100;

/** The first and the last stop keep to the ends of the line. The others stand centered below their dots. */
function findAlignment(index: number, count: number): string {
  if (index === 0) {
    return '';
  }

  return index === count - 1 ? 'items-end' : '-translate-x-1/2 items-center';
}

/** The stops of a night at their places on the line of the night. A phone shows them as a list. */
export function NightTimetable({ now, stops }: NightTimetableProps): JSX.Element {
  const leavesAt = stops[0]?.time ?? '';
  const arrivesAt = stops.at(-1)?.time ?? '';
  const night = measureNight(leavesAt, arrivesAt);

  function isPast(time: string): boolean {
    return now !== undefined && measureNight(leavesAt, time) < measureNight(leavesAt, now);
  }

  return (
    <div className="flex flex-col gap-5">
      <NightLine
        arrivesAt={arrivesAt}
        leavesAt={leavesAt}
        now={now}
        stops={stops.slice(1, -1).map(({ time }) => time)}
      />

      <ol className="relative flex h-16 flex-col">
        {stops.map(({ city, time }, index) => {
          const isLast = index === stops.length - 1;

          return (
            <li
              className={`absolute flex flex-col ${findAlignment(index, stops.length)} ${isPast(time) ? 'text-quiet' : ''}`}
              key={city}
              style={
                isLast
                  ? { right: 0 }
                  : { left: `${(measureNight(leavesAt, time) / night) * PERCENT}%` }
              }
            >
              <span className="text-lg font-semibold">{translate(city)}</span>
              <span className="tabular-nums">{time}</span>
            </li>
          );
        })}
      </ol>
    </div>
  );
}
