import type { JSX } from 'react';

import { formatPrice, formatShortDay } from '#src/format.ts';
import { INNSBRUCK, NIGHTS_TO_INNSBRUCK } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

import { Blind } from './blind.tsx';
import { CoachRow } from './coach-row.tsx';
import { PageLink } from './page-link.tsx';
import { TrainWindow } from './train-window.tsx';

const FULLY_CLOSED = 100;

/** One window for each night of a week. A night without a train has its blind down. */
export function NightWindows(): JSX.Element {
  return (
    <CoachRow>
      {NIGHTS_TO_INNSBRUCK.map(({ date, price }, index) => (
        <li
          className={`flex gap-4 md:grow md:basis-0 md:flex-col md:gap-14 ${
            index === 0 ? 'max-md:flex-col max-md:gap-14 max-md:pb-4' : ''
          }`}
          key={date}
        >
          <TrainWindow
            className={`shrink-0 md:h-144 md:w-full xl:h-126 ${index === 0 ? 'h-80 w-full' : 'h-32 w-28'}`}
          >
            <Landscape isTall={index > 0} name={INNSBRUCK.landscape} />
            {price === null && <Blind closedPercent={FULLY_CLOSED} />}
          </TrainWindow>

          <div className="flex flex-col items-start justify-center gap-1 md:justify-start">
            <h2 className="text-xl font-semibold md:max-xl:text-base">{formatShortDay(date)}</h2>

            {price === null ? (
              <p className="text-quiet">{translate('nightNoTrain')}</p>
            ) : (
              <PageLink
                className="text-lg font-semibold tabular-nums underline underline-offset-4"
                page="route"
              >
                {formatPrice(price)}
              </PageLink>
            )}
          </div>
        </li>
      ))}
    </CoachRow>
  );
}
