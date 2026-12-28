import type { JSX } from 'react';

import { formatPrice, formatShortDay } from '#src/format.ts';
import { DEPARTURE_DAY, VENICE } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

import { Blind } from './blind.tsx';
import { TrainWindow } from './train-window.tsx';

const PRICE_OF_BREAKFAST = 12;

interface OrderWindowProps {
  /** The blind goes up while a person comes closer to the ticket. */
  readonly closedPercent: number;
}

export function OrderWindow({ closedPercent }: OrderWindowProps): JSX.Element {
  const { arrivesAt, landscape, leavesAt, price, to, train } = VENICE;

  return (
    <aside className="flex flex-col gap-6 bg-frame p-5 text-linen md:p-10 xl:w-5/12 xl:px-14">
      <TrainWindow className="h-56 md:h-64 xl:h-auto xl:grow">
        <Landscape name={landscape} />
        <Blind closedPercent={closedPercent} />
      </TrainWindow>

      <div className="flex items-end justify-between gap-4">
        <div>
          <h2 className="text-4xl font-semibold tracking-tight md:text-5xl">{translate(to)}</h2>

          <p className="text-lg">
            {formatShortDay(DEPARTURE_DAY)}, {train}
          </p>
        </div>

        <p className="text-right text-lg tabular-nums">
          {leavesAt}
          <br />
          {arrivesAt}
        </p>
      </div>

      <dl className="hidden grid-cols-2 gap-y-1.5 border-t border-current/30 pt-5 text-lg tabular-nums md:grid">
        <dt>{translate('orderBerth', { number: '32' })}</dt>
        <dd className="text-right">{formatPrice(price)}</dd>
        <dt>{translate('breakfastShort')}</dt>
        <dd className="text-right">{formatPrice(PRICE_OF_BREAKFAST)}</dd>
        <dt className="pt-2 text-2xl font-semibold">{translate('orderTotal')}</dt>

        <dd className="pt-2 text-right text-2xl font-semibold">
          {formatPrice(price + PRICE_OF_BREAKFAST)}
        </dd>
      </dl>
    </aside>
  );
}
