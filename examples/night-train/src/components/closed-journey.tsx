import type { JSX } from 'react';

import type { Journey } from '#src/journeys.ts';

import { formatPrice } from '#src/format.ts';
import { describeBerths, hasFewBerths } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

import { ArrowIcon } from './arrow-icon.tsx';
import { TrainWindow } from './train-window.tsx';

interface ClosedJourneyProps {
  readonly journey: Journey;
  readonly onOpen: () => void;
}

export function ClosedJourney({ journey, onOpen }: ClosedJourneyProps): JSX.Element {
  const { arrivesAt, freeBerths, landscape, leavesAt, price, to } = journey;

  return (
    <li className="group relative flex gap-4 md:grow md:basis-0 md:flex-col md:gap-14">
      <TrainWindow className="h-32 w-28 shrink-0 md:h-144 md:w-full xl:h-126">
        <Landscape isTall name={landscape} />
      </TrainWindow>

      <div className="flex flex-1 flex-col justify-center gap-1 md:justify-start">
        <button
          aria-expanded="false"
          className="self-start text-left text-2xl font-semibold outline-offset-4 outline-action group-hover:underline after:absolute after:inset-0 after:rounded-4xl focus-visible:outline-2 md:text-xl md:max-xl:text-lg ja:md:max-xl:text-xs"
          onClick={onOpen}
          type="button"
        >
          {translate(to)}
        </button>

        <p className="flex items-center gap-1.5 text-quiet tabular-nums md:max-xl:flex-col md:max-xl:items-start md:max-xl:gap-0">
          {leavesAt}
          <ArrowIcon className="h-2.5 w-4 md:max-xl:hidden" />
          <span>{arrivesAt}</span>
        </p>

        <p className="flex flex-wrap items-baseline gap-x-3 md:mt-2 md:flex-col">
          <span className="text-lg font-semibold tabular-nums">{formatPrice(price)}</span>

          <span className={hasFewBerths(freeBerths) ? 'text-signal' : 'text-quiet'}>
            {describeBerths(freeBerths)}
          </span>
        </p>
      </div>
    </li>
  );
}
