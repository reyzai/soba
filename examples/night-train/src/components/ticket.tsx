import type { JSX } from 'react';

import type { Journey } from '#src/journeys.ts';
import type { LandscapeName } from '#src/landscapes/landscape.tsx';

import { formatShortDay } from '#src/format.ts';
import { DEPARTURE_DAY } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { Snowfall } from '#src/landscapes/snowfall.tsx';
import { translate } from '#src/messages.ts';

import { HeronEmblem } from './heron-emblem.tsx';
import { TicketCode } from './ticket-code.tsx';
import { TicketPlace } from './ticket-place.tsx';
import { TicketTime } from './ticket-time.tsx';

export interface NewTimes {
  readonly arrivesAt: string;
  readonly leavesAt: string;
}

interface TicketProps {
  readonly isPunched?: boolean;
  readonly isSnowing?: boolean;
  readonly journey: Journey;
  readonly landscape: LandscapeName;
  readonly newTimes?: NewTimes | undefined;
  readonly passenger: string;
  readonly platform?: string | undefined;
}

export function Ticket({
  isPunched = false,
  isSnowing = false,
  journey,
  landscape,
  newTimes,
  passenger,
  platform,
}: TicketProps): JSX.Element {
  const { arrivesAt, from, leavesAt, to, train } = journey;
  const isBoarding = platform !== undefined;

  return (
    <article
      aria-label={translate('ticketLabel', { train })}
      className={`relative flex flex-col rounded-4xl p-2.5 xl:h-165 xl:flex-row ${
        isBoarding ? 'bg-lamp text-on-lamp' : 'bg-panel'
      }`}
    >
      <div
        className="relative h-100 overflow-hidden rounded-3xl text-ink md:h-120 xl:h-auto xl:flex-1"
        data-snowing={isSnowing || undefined}
      >
        <Landscape className="absolute inset-0 size-full" name={landscape} />
        {isSnowing && <Snowfall />}

        {!isBoarding && (
          <div className="relative flex justify-between gap-4 p-5 md:p-9">
            <TicketTime city={translate(from)} newTime={newTimes?.leavesAt} time={leavesAt} />

            <TicketTime
              city={translate(to)}
              isArrival
              newTime={newTimes?.arrivesAt}
              time={arrivesAt}
            />
          </div>
        )}
      </div>

      <div className="relative m-2.5 mb-0 flex flex-col justify-between gap-7 border-dashed border-current/35 px-2.5 pt-7 pb-4 max-xl:border-t-2 xl:my-0 xl:mr-0 xl:w-100 xl:border-l-2 xl:py-6 xl:pr-5 xl:pl-8">
        <span className="absolute -top-4 -left-9 size-8 rounded-full bg-wall xl:-top-6.5 xl:-left-4.25" />
        <span className="absolute -top-4 -right-9 size-8 rounded-full bg-wall xl:top-auto xl:right-auto xl:-bottom-6.5 xl:-left-4.25" />

        <div className="flex items-start justify-between">
          <div>
            <p className="text-2xl font-semibold">{passenger}</p>
            <p className="text-lg opacity-80">{train}</p>
            <p className="text-lg opacity-80">{formatShortDay(DEPARTURE_DAY)}</p>
          </div>

          <HeronEmblem />
        </div>

        {isBoarding ? (
          <div className="flex items-end justify-between gap-6">
            <TicketCode />

            <p className="flex flex-col items-end font-semibold">
              <span className="text-2xl">{translate('ticketPlatform')}</span>
              <span className="text-9xl leading-none tracking-tighter">{platform}</span>
            </p>
          </div>
        ) : (
          <TicketCode />
        )}

        <dl className="flex justify-between gap-6">
          <TicketPlace label={translate('ticketCoach')}>14</TicketPlace>
          <TicketPlace label={translate('ticketCabin')}>3</TicketPlace>
          <TicketPlace label={translate('ticketBerth')}>32</TicketPlace>
        </dl>

        <p className="text-lg opacity-80">
          {isBoarding
            ? translate('ticketTimes', { arrivesAt, leavesAt })
            : translate('ticketBerthPlace')}
        </p>

        {isPunched && <span className="absolute right-8 bottom-6 size-12 rounded-full bg-wall" />}
      </div>
    </article>
  );
}
