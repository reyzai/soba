import type { JSX } from 'react';

import { JOURNEYS } from '#src/journeys.ts';
import { Landscape } from '#src/landscapes/landscape.tsx';

import { Blind } from './blind.tsx';
import { CoachRow } from './coach-row.tsx';
import { TrainWindow } from './train-window.tsx';

const FULLY_CLOSED = 100;
const NEXT_BLIND = 11;

/** The windows of the results while the trains load. Each blind is a little further up than the last one. */
export function LoadingWindows(): JSX.Element {
  return (
    <CoachRow smallWindows={4}>
      {JOURNEYS.map(({ landscape, train }, index) => (
        <li
          className={`flex gap-4 md:flex-col md:gap-14 xl:basis-0 ${
            index === 0
              ? 'max-md:flex-col max-md:gap-14 max-md:pb-4 md:max-xl:col-span-full xl:grow-4'
              : 'md:max-xl:pt-14 xl:grow'
          }`}
          key={train}
        >
          <TrainWindow
            className={`shrink-0 md:w-full xl:h-126 ${index === 0 ? 'h-80 w-full md:h-94' : 'h-32 w-28 md:h-60'}`}
          >
            <Landscape isTall={index > 0} name={landscape} />
            <Blind closedPercent={FULLY_CLOSED - index * NEXT_BLIND} />
          </TrainWindow>

          <div className="flex grow flex-col justify-center gap-3 md:justify-start">
            <span className="h-7 w-3/5 rounded-md bg-line" />
            <span className="h-4 w-4/5 rounded-md bg-line" />
            <span className="h-4 w-2/5 rounded-md bg-line" />
          </div>
        </li>
      ))}
    </CoachRow>
  );
}
