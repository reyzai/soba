import type { JSX } from 'react';

import type { NightStop } from '#src/journeys.ts';
import type { LandscapeName } from '#src/landscapes/landscape.tsx';
import type { MessageKey } from '#src/messages.ts';

import { VENICE } from '#src/journeys.ts';
import { translate } from '#src/messages.ts';

import { DormerMark } from './dormer-mark.tsx';
import { FullWindow } from './full-window.tsx';
import { InfoTile } from './info-tile.tsx';
import { NightProgress } from './night-progress.tsx';
import { Sill } from './sill.tsx';
import { WindowPage } from './window-page.tsx';

interface WhereMomentProps {
  readonly breakfastAt: string;
  readonly isSnowing?: boolean;
  readonly landscape: LandscapeName;
  readonly now: string;
  readonly placeKey: MessageKey;
  readonly stops: readonly NightStop[];
  readonly titleKey: MessageKey;
  readonly wakeUpAt: string;
}

export function WhereMoment({
  breakfastAt,
  isSnowing = false,
  landscape,
  now,
  placeKey,
  stops,
  titleKey,
  wakeUpAt,
}: WhereMomentProps): JSX.Element {
  return (
    <WindowPage>
      <FullWindow isSnowing={isSnowing} landscape={landscape}>
        <div className="flex flex-col gap-8 p-5 md:p-10 xl:px-14">
          <header className="flex items-center justify-between">
            <DormerMark />
            <p className="text-lg font-medium">{VENICE.train}</p>
          </header>

          <div>
            <p className="text-8xl leading-none font-semibold tracking-tight tabular-nums md:text-9xl">
              {now}
            </p>

            <p className="text-2xl font-medium text-balance md:text-4xl">{translate(placeKey)}</p>
          </div>
        </div>
      </FullWindow>

      <Sill>
        <div className="flex flex-col gap-6 xl:flex-row xl:gap-14">
          <div className="flex grow flex-col gap-6">
            <h1 className="text-2xl font-semibold text-balance md:text-3xl">
              {translate(titleKey)}
            </h1>

            <NightProgress now={now} stops={stops} />
          </div>

          <div className="grid shrink-0 grid-cols-2 gap-3 md:h-36 xl:w-96">
            <InfoTile isLit label={translate('wakeUpShort')} page="wake-up" time={wakeUpAt} />
            <InfoTile label={translate('breakfastShort')} page="breakfast" time={breakfastAt} />
          </div>
        </div>
      </Sill>
    </WindowPage>
  );
}
