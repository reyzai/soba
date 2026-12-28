import type { JSX } from 'react';

import type { Journey } from '#src/journeys.ts';

import { formatDuration, formatPrice, measureNight } from '#src/format.ts';
import { describeBerths } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

import { ActionLink } from './action-link.tsx';
import { NightLine } from './night-line.tsx';
import { TrainWindow } from './train-window.tsx';

interface OpenJourneyProps {
  readonly journey: Journey;
}

export function OpenJourney({ journey }: OpenJourneyProps): JSX.Element {
  const { arrivesAt, freeBerths, landscape, leavesAt, price, to, train } = journey;

  return (
    <li className="flex flex-col gap-14 max-xl:-order-1 max-md:pb-4 md:max-xl:col-span-full xl:grow-4 xl:basis-0">
      <TrainWindow className="h-80 md:h-94 xl:h-126">
        <Landscape name={landscape} />
      </TrainWindow>

      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-end gap-x-8 gap-y-4">
          <div className="grow">
            <h2 className="text-5xl font-semibold tracking-tight">{translate(to)}</h2>

            <p className="text-quiet">
              {train}, {describeBerths(freeBerths)}
            </p>
          </div>

          <ActionLink page="route">
            {translate('resultsOpenRoute', { price: formatPrice(price) })}
          </ActionLink>
        </div>

        <div className="flex flex-col gap-2">
          <p className="flex justify-between text-2xl font-medium tabular-nums">
            <span>{leavesAt}</span>
            <span>{arrivesAt}</span>
          </p>

          <NightLine arrivesAt={arrivesAt} leavesAt={leavesAt} />

          <p className="text-quiet">
            {translate('resultsDuration', {
              duration: formatDuration(measureNight(leavesAt, arrivesAt)),
            })}
          </p>
        </div>
      </div>
    </li>
  );
}
