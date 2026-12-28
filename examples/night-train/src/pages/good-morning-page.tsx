import type { JSX } from 'react';

import { ActionButton } from '#src/components/action-button.tsx';
import { FullWindow } from '#src/components/full-window.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { Sill } from '#src/components/sill.tsx';
import { WindowPage } from '#src/components/window-page.tsx';
import { translate } from '#src/messages.ts';

export function GoodMorningPage(): JSX.Element {
  return (
    <WindowPage>
      <FullWindow isDawn landscape="lagoon">
        <PageHeader />

        <div className="px-5 pt-2 md:px-10 md:pt-8 xl:px-14">
          <h1 className="text-2xl font-medium text-balance md:text-4xl">
            {translate('morningTitle')}
          </h1>

          <p className="text-9xl leading-none font-semibold tracking-tighter tabular-nums md:text-giant">
            07:46
          </p>
        </div>
      </FullWindow>

      <Sill>
        <div className="flex flex-col gap-5 xl:flex-row xl:items-center xl:justify-between">
          <p className="text-lg text-pretty md:text-xl">{translate('morningDescription')}</p>

          <div className="flex gap-3 max-md:flex-col">
            <ActionButton>{translate('morningAwake')}</ActionButton>
            <ActionButton isQuiet>{translate('morningLater')}</ActionButton>
          </div>
        </div>
      </Sill>
    </WindowPage>
  );
}
