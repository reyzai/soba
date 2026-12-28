import type { JSX } from 'react';

import { ActionButton } from '#src/components/action-button.tsx';
import { FullWindow } from '#src/components/full-window.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { Sill } from '#src/components/sill.tsx';
import { WindowPage } from '#src/components/window-page.tsx';
import { translate } from '#src/messages.ts';

/** A tunnel is dark by day too, so the page keeps the dark look. */
export function ConnectionLostPage(): JSX.Element {
  return (
    <div className="dark">
      <WindowPage>
        <FullWindow landscape="tunnel">
          <PageHeader />

          <h1 className="px-5 pt-2 text-5xl leading-none font-semibold tracking-tight text-balance md:px-10 md:pt-6 md:text-7xl xl:px-14 ja:max-md:text-4xl">
            {translate('tunnelTitle')}
          </h1>
        </FullWindow>

        <Sill>
          <div className="flex flex-col gap-5 md:flex-row md:items-center md:justify-between">
            <p className="max-w-2xl text-lg text-pretty md:text-xl">
              {translate('tunnelDescription')}
            </p>

            <ActionButton>{translate('tunnelTryAgain')}</ActionButton>
          </div>
        </Sill>
      </WindowPage>
    </div>
  );
}
