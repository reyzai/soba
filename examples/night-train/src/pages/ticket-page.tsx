import type { JSX } from 'react';

import type { NewTimes } from '#src/components/ticket.tsx';
import type { LandscapeName } from '#src/landscapes/landscape.tsx';
import type { MessageKey } from '#src/messages.ts';

import { PageHeader } from '#src/components/page-header.tsx';
import { Ticket } from '#src/components/ticket.tsx';
import { VENICE } from '#src/journeys.ts';
import { translate } from '#src/messages.ts';

interface TicketMoment {
  readonly descriptionKey: MessageKey;
  readonly isArrived?: boolean;
  readonly isSnowing?: boolean;
  readonly landscape: LandscapeName;
  readonly newTimes?: NewTimes;
  readonly platform?: string;
  readonly titleKey: MessageKey;
}

const MOMENTS = {
  arrived: {
    descriptionKey: 'ticketArrivedDescription',
    isArrived: true,
    landscape: 'lagoon',
    titleKey: 'ticketArrivedTitle',
  },
  boarding: {
    descriptionKey: 'ticketBoardingDescription',
    landscape: 'station',
    platform: '7',
    titleKey: 'ticketBoardingTitle',
  },
  delayed: {
    descriptionKey: 'ticketDelayedDescription',
    isSnowing: true,
    landscape: 'alps',
    newTimes: { arrivesAt: '09:06', leavesAt: '19:44' },
    titleKey: 'ticketDelayedTitle',
  },
  tomorrow: {
    descriptionKey: 'ticketTomorrowDescription',
    landscape: 'lagoon',
    titleKey: 'ticketTomorrowTitle',
  },
} satisfies Record<string, TicketMoment>;

interface TicketPageProps {
  readonly moment: keyof typeof MOMENTS;
}

export function TicketPage({ moment }: TicketPageProps): JSX.Element {
  const {
    descriptionKey,
    isArrived,
    isSnowing,
    landscape,
    newTimes,
    platform,
    titleKey,
  }: TicketMoment = MOMENTS[moment];

  return (
    <div className="min-h-dvh">
      <PageHeader />

      <main className="flex flex-col gap-6 px-5 pt-2 pb-16 md:gap-8 md:px-10 xl:px-14">
        <div className="flex flex-col gap-2">
          <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-6xl">
            {translate(titleKey)}
          </h1>

          <p className="max-w-4xl text-lg text-pretty text-quiet md:text-xl">
            {translate(descriptionKey)}
          </p>
        </div>

        <Ticket
          isArrived={isArrived ?? false}
          isSnowing={isSnowing ?? false}
          journey={VENICE}
          landscape={landscape}
          newTimes={newTimes}
          passenger="Mila Brandt"
          platform={platform}
        />
      </main>
    </div>
  );
}
