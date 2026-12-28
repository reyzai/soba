import type { Journey } from '#src/journeys.ts';

import { BUDAPEST, INNSBRUCK, NICE, STOCKHOLM } from '#src/journeys.ts';

export interface Trip {
  readonly date: string;
  readonly isPast: boolean;
  readonly journey: Journey;
}

export const OTHER_TRIPS: readonly Trip[] = [
  { date: '2026-12-11', isPast: false, journey: STOCKHOLM },
  { date: '2027-02-05', isPast: false, journey: INNSBRUCK },
  { date: '2026-08-21', isPast: true, journey: NICE },
  { date: '2026-05-01', isPast: true, journey: BUDAPEST },
];
