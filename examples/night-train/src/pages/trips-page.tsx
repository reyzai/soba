import type { JSX } from 'react';

import { ActionLink } from '#src/components/action-link.tsx';
import { CoachBand } from '#src/components/coach-band.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { TrainWindow } from '#src/components/train-window.tsx';
import { TripRow } from '#src/components/trip-row.tsx';
import { formatDay } from '#src/format.ts';
import { DEPARTURE_DAY, VENICE } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';
import { OTHER_TRIPS } from '#src/trips.ts';

export function TripsPage(): JSX.Element {
  const { arrivesAt, landscape, leavesAt, to, train } = VENICE;

  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader />

      <main className="flex flex-col gap-8 pb-12">
        <h1 className="px-5 pt-2 text-4xl font-semibold tracking-tight md:px-10 md:text-5xl xl:px-14">
          {translate('tripsTitle')}
        </h1>

        <CoachBand>
          <div className="flex flex-col gap-6 md:flex-row md:gap-10">
            <TrainWindow className="h-64 md:h-120 md:w-3/5 xl:h-94 xl:w-2/3">
              <Landscape name={landscape} />
            </TrainWindow>

            <div className="flex grow flex-col justify-between gap-6">
              <div>
                <p className="text-lg">{translate('tripsNext')}</p>

                <h2 className="text-5xl font-semibold tracking-tight xl:text-7xl ja:text-4xl ja:xl:text-6xl">
                  {translate(to)}
                </h2>

                <p className="text-lg text-pretty">
                  {formatDay(DEPARTURE_DAY)}, {train}
                </p>
              </div>

              <p className="flex gap-8 text-3xl font-semibold tabular-nums xl:text-4xl">
                <span>{leavesAt}</span>
                <span>{arrivesAt}</span>
              </p>

              <div className="dark flex">
                <ActionLink page="ticket">{translate('tripsOpenTicket')}</ActionLink>
              </div>
            </div>
          </div>
        </CoachBand>

        <ul className="grid gap-6 px-5 md:grid-cols-4 md:gap-5 md:px-10 xl:px-14">
          {OTHER_TRIPS.map((trip) => (
            <TripRow key={trip.date} trip={trip} />
          ))}
        </ul>
      </main>
    </div>
  );
}
