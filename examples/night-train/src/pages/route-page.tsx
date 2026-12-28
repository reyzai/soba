import type { JSX } from 'react';

import type { Journey, NightStop } from '#src/journeys.ts';

import { ActionButton } from '#src/components/action-button.tsx';
import { ActionLink } from '#src/components/action-link.tsx';
import { Blind } from '#src/components/blind.tsx';
import { CabinOffers } from '#src/components/cabin-offers.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { StopList } from '#src/components/stop-list.tsx';
import { formatDuration, measureNight } from '#src/format.ts';
import { describeBerths, hasFewBerths } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

const SOLD_OUT_BLIND = 62;

interface RoutePageProps {
  readonly journey: Journey;
  readonly stops: readonly NightStop[];
}

export function RoutePage({ journey, stops }: RoutePageProps): JSX.Element {
  const { arrivesAt, freeBerths, landscape, leavesAt, price, to, train } = journey;
  const isSoldOut = freeBerths === 0;

  return (
    <div className="flex min-h-dvh flex-col xl:flex-row">
      <div className="relative h-96 shrink-0 overflow-hidden rounded-b-4xl md:h-120 xl:sticky xl:top-0 xl:h-dvh xl:min-h-250 xl:w-7/12 xl:rounded-r-4xl xl:rounded-bl-none">
        <Landscape className="absolute inset-0 size-full" hasHighSky name={landscape} />
        {isSoldOut && <Blind closedPercent={SOLD_OUT_BLIND} />}
        <PageHeader />

        <h1 className="relative px-5 text-6xl font-semibold tracking-tight md:px-10 md:text-8xl xl:px-14 xl:pt-4 ja:max-md:text-5xl">
          {translate(to)}
        </h1>
      </div>

      <main className="flex grow flex-col gap-7 p-5 pb-10 md:p-10 xl:justify-center xl:px-14">
        <div>
          <p className="text-2xl font-semibold">{train}</p>

          <p className="text-lg text-quiet">
            {translate('resultsDuration', {
              duration: formatDuration(measureNight(leavesAt, arrivesAt)),
            })}
          </p>
        </div>

        <StopList stops={stops} />
        <CabinOffers isSoldOut={isSoldOut} price={price} />

        {isSoldOut ? (
          <div className="flex flex-col gap-4">
            <p className="text-lg text-pretty">
              <strong className="font-semibold text-signal">{translate('soldOutTitle')}</strong>{' '}
              {translate('soldOutDescription')}
            </p>

            <ActionButton>{translate('soldOutTellMe')}</ActionButton>
          </div>
        ) : (
          <div className="flex flex-col gap-4">
            <p
              className={`text-lg ${hasFewBerths(freeBerths) ? 'font-semibold text-signal' : 'text-quiet'}`}
            >
              {describeBerths(freeBerths)}
            </p>

            <ActionLink page="cabin">{translate('routeChooseBerth')}</ActionLink>
          </div>
        )}
      </main>
    </div>
  );
}
