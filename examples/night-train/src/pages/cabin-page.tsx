import type { JSX } from 'react';

import { useState } from 'react';

import { ActionLink } from '#src/components/action-link.tsx';
import { CoachPlan } from '#src/components/coach-plan.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { formatPrice } from '#src/format.ts';
import { VENICE } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

interface CabinPageProps {
  readonly initialBerth: string | null;
}

export function CabinPage({ initialBerth }: CabinPageProps): JSX.Element {
  const [berth, setBerth] = useState(initialBerth);

  return (
    <div className="flex min-h-dvh flex-col overflow-x-clip">
      <div className="relative isolate h-80 shrink-0 md:h-110">
        <Landscape
          className="absolute top-0 left-0 -z-10 h-5/4 w-3/2 max-w-none md:w-5/4"
          hasHighSky
          name={VENICE.landscape}
        />

        <PageHeader />

        <h1 className="px-5 text-4xl font-semibold tracking-tight text-balance md:px-10 md:text-5xl xl:px-14 xl:text-6xl">
          {translate('cabinTitle')}
        </h1>
      </div>

      <main className="flex grow flex-col gap-8 pb-8">
        <div className="relative -mt-16 px-3 md:pr-0 md:pl-10 xl:pl-14">
          <CoachPlan chosenBerth={berth} onChoose={setBerth} />
        </div>

        <div
          aria-live="polite"
          className="flex flex-col gap-5 px-5 md:flex-row md:items-center md:justify-between md:px-10 xl:px-14"
        >
          {berth === null ? (
            <p className="text-xl text-pretty text-quiet">{translate('cabinHint')}</p>
          ) : (
            <>
              <div>
                <p className="text-3xl font-semibold">
                  {translate('cabinChosen', { cabin: berth.slice(0, -1), number: berth })}
                </p>

                <p className="text-lg text-quiet">{translate('ticketBerthPlace')}</p>
              </div>

              <ActionLink page="checkout">
                {translate('cabinContinue', { price: formatPrice(VENICE.price) })}
              </ActionLink>
            </>
          )}
        </div>
      </main>
    </div>
  );
}
