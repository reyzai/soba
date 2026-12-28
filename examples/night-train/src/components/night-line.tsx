import type { JSX } from 'react';

import { measureNight } from '#src/format.ts';

const PERCENT = 100;
const NO_STOPS: readonly string[] = [];

interface NightLineProps {
  readonly arrivesAt: string;
  readonly leavesAt: string;
  /** Where the train is now. The line shows it as the moon. */
  readonly now?: string | undefined;
  readonly stops?: readonly string[];
}

/** The night of a journey as a line, from the dusk of the departure to the dawn of the arrival. */
export function NightLine({
  arrivesAt,
  leavesAt,
  now,
  stops = NO_STOPS,
}: NightLineProps): JSX.Element {
  const night = measureNight(leavesAt, arrivesAt);

  function toOffset(time: string): string {
    return `${(measureNight(leavesAt, time) / night) * PERCENT}%`;
  }

  return (
    <div aria-hidden="true" className="relative h-2 rounded-full bg-night-line">
      {stops.map((time) => (
        <span
          className="absolute top-1/2 size-1 -translate-1/2 rounded-full bg-linen"
          key={time}
          style={{ left: toOffset(time) }}
        />
      ))}

      {now !== undefined && (
        <span
          className="absolute top-1/2 size-6 -translate-1/2 rounded-full border-4 border-panel bg-lamp ring-2 ring-deep"
          style={{ left: toOffset(now) }}
        />
      )}
    </div>
  );
}
