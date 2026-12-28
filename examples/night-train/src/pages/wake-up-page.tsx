import type { JSX } from 'react';

import { useState } from 'react';

import { ActionButton } from '#src/components/action-button.tsx';
import { Blind } from '#src/components/blind.tsx';
import { FullWindow } from '#src/components/full-window.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { Sill } from '#src/components/sill.tsx';
import { WakeUpChoice } from '#src/components/wake-up-choice.tsx';
import { WindowPage } from '#src/components/window-page.tsx';
import { translate } from '#src/messages.ts';

const NIGHT_BLIND = 66;

export function WakeUpPage(): JSX.Element {
  const [time, setTime] = useState('07:46');

  return (
    <WindowPage>
      <FullWindow landscape="lagoon">
        <Blind closedPercent={NIGHT_BLIND} />
        <PageHeader />

        <div className="relative px-5 pt-2 md:px-10 md:pt-8 xl:px-14">
          <h1 className="text-2xl font-medium text-balance md:text-4xl">
            {translate('wakeUpTitle')}
          </h1>

          <p className="text-9xl leading-none font-semibold tracking-tighter tabular-nums md:text-giant">
            {time}
          </p>
        </div>
      </FullWindow>

      <Sill>
        <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-10">
          <div className="md:w-120">
            <WakeUpChoice onChoose={setTime} time={time} />
          </div>

          <ActionButton>{translate('wakeUpSet')}</ActionButton>
        </div>
      </Sill>
    </WindowPage>
  );
}
