import type { LandscapeName } from '#src/landscapes/landscape.tsx';
import type { MessageKey } from '#src/messages.ts';

import { translate } from '#src/messages.ts';

const FEW_BERTHS = 5;

export interface NightStop {
  readonly city: MessageKey;
  readonly time: string;
}

export interface Journey {
  readonly arrivesAt: string;
  readonly freeBerths: number;
  readonly from: MessageKey;
  readonly landscape: LandscapeName;
  readonly leavesAt: string;
  readonly price: number;
  readonly to: MessageKey;
  readonly train: string;
}

export function hasFewBerths(freeBerths: number): boolean {
  return freeBerths <= FEW_BERTHS;
}

export function describeBerths(freeBerths: number): string {
  return translate(hasFewBerths(freeBerths) ? 'berthsFew' : 'berthsFree', { count: freeBerths });
}

export const DEPARTURE_DAY = '2026-10-14';
export const ARRIVAL_DAY = '2026-10-15';

export const VENICE: Journey = {
  arrivesAt: '08:26',
  freeBerths: 14,
  from: 'cityBerlin',
  landscape: 'lagoon',
  leavesAt: '19:04',
  price: 89,
  to: 'cityVenice',
  train: 'Heron 417',
};

export const INNSBRUCK: Journey = {
  arrivesAt: '06:52',
  freeBerths: 22,
  from: 'cityBerlin',
  landscape: 'alps',
  leavesAt: '21:18',
  price: 74,
  to: 'cityInnsbruck',
  train: 'Marmot 233',
};

export const STOCKHOLM: Journey = {
  arrivesAt: '09:47',
  freeBerths: 3,
  from: 'cityBerlin',
  landscape: 'north',
  leavesAt: '18:33',
  price: 112,
  to: 'cityStockholm',
  train: 'Eider 305',
};

export const BUDAPEST: Journey = {
  arrivesAt: '08:11',
  freeBerths: 31,
  from: 'cityBerlin',
  landscape: 'city',
  leavesAt: '20:46',
  price: 69,
  to: 'cityBudapest',
  train: 'Stork 471',
};

export const NICE: Journey = {
  arrivesAt: '10:05',
  freeBerths: 9,
  from: 'cityBerlin',
  landscape: 'coast',
  leavesAt: '17:52',
  price: 129,
  to: 'cityNice',
  train: 'Swift 189',
};

export const JOURNEYS = [VENICE, INNSBRUCK, STOCKHOLM, BUDAPEST, NICE] as const;

export const VENICE_STOPS: readonly NightStop[] = [
  { city: 'cityBerlin', time: '19:04' },
  { city: 'cityNuremberg', time: '22:18' },
  { city: 'cityInnsbruck', time: '02:09' },
  { city: 'cityVerona', time: '05:41' },
  { city: 'cityVenice', time: '08:26' },
];

export const STOCKHOLM_STOPS: readonly NightStop[] = [
  { city: 'cityBerlin', time: '18:33' },
  { city: 'cityHamburg', time: '21:02' },
  { city: 'cityCopenhagen', time: '01:38' },
  { city: 'cityMalmo', time: '02:46' },
  { city: 'cityStockholm', time: '09:47' },
];

export const NICE_STOPS: readonly NightStop[] = [
  { city: 'cityBerlin', time: '17:52' },
  { city: 'cityFrankfurt', time: '22:06' },
  { city: 'cityLyon', time: '04:39' },
  { city: 'cityMarseille', time: '07:28' },
  { city: 'cityNice', time: '10:05' },
];

interface Night {
  readonly date: string;
  /** Null on a night without a train. */
  readonly price: number | null;
}

export const NIGHTS_TO_INNSBRUCK: readonly Night[] = [
  { date: '2026-10-15', price: null },
  { date: '2026-10-16', price: 92 },
  { date: '2026-10-17', price: 92 },
  { date: '2026-10-18', price: 74 },
  { date: '2026-10-19', price: null },
  { date: '2026-10-20', price: 74 },
  { date: '2026-10-21', price: 74 },
];

export const VENICE_STOPS_LATE: readonly NightStop[] = [
  { city: 'cityBerlin', time: '19:44' },
  { city: 'cityNuremberg', time: '22:58' },
  { city: 'cityInnsbruck', time: '02:49' },
  { city: 'cityVerona', time: '06:21' },
  { city: 'cityVenice', time: '09:06' },
];
