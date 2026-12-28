import type { JSX } from 'react';

import { ActionLink } from '#src/components/action-link.tsx';
import { Blind } from '#src/components/blind.tsx';
import { CoachBand } from '#src/components/coach-band.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { TrainWindow } from '#src/components/train-window.tsx';
import { Landscape } from '#src/landscapes/landscape.tsx';
import { translate } from '#src/messages.ts';

const WINDOWS = [
  { closedPercent: 100, landscape: 'alps' },
  { closedPercent: 78, landscape: 'north' },
  { closedPercent: 100, landscape: 'city' },
] as const;

export function NoTripsPage(): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <PageHeader />

      <main className="flex grow flex-col gap-8 pb-10">
        <div className="flex flex-col gap-2 px-5 pt-2 md:px-10 xl:px-14">
          <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-6xl">
            {translate('noTripsTitle')}
          </h1>

          <p className="max-w-2xl text-lg text-pretty text-quiet md:text-xl">
            {translate('noTripsDescription')}
          </p>
        </div>

        <CoachBand>
          <div className="flex gap-3 md:gap-6">
            {WINDOWS.map(({ closedPercent, landscape }) => (
              <TrainWindow className="h-96 grow basis-0 md:h-150 xl:h-120" key={landscape}>
                <Landscape name={landscape} />
                <Blind closedPercent={closedPercent} />
              </TrainWindow>
            ))}
          </div>
        </CoachBand>

        <div className="flex flex-col px-5 md:flex-row md:px-10 xl:px-14">
          <ActionLink page="search">{translate('noTripsFind')}</ActionLink>
        </div>
      </main>
    </div>
  );
}
