import type { JSX } from 'react';

import { ActionButton } from '#src/components/action-button.tsx';
import { FullWindow } from '#src/components/full-window.tsx';
import { PageHeader } from '#src/components/page-header.tsx';
import { SearchField } from '#src/components/search-field.tsx';
import { Sill } from '#src/components/sill.tsx';
import { WindowPage } from '#src/components/window-page.tsx';
import { formatShortDay } from '#src/format.ts';
import { DEPARTURE_DAY } from '#src/journeys.ts';
import { translate } from '#src/messages.ts';

export function SearchStartPage(): JSX.Element {
  return (
    <WindowPage>
      <FullWindow landscape="coast">
        <PageHeader />

        <h1 className="max-w-4xl px-5 pt-2 text-5xl leading-none font-semibold tracking-tight text-balance md:px-10 md:pt-6 md:text-7xl xl:px-14 xl:text-8xl ja:max-md:text-4xl">
          {translate('searchTitle')}
        </h1>
      </FullWindow>

      <Sill>
        <form
          className="flex flex-col gap-5 md:flex-row md:flex-wrap md:items-end md:gap-8"
          onSubmit={(event) => {
            event.preventDefault();
          }}
        >
          <SearchField
            label={translate('searchFrom')}
            name="from"
            value={translate('cityBerlin')}
          />

          <SearchField
            label={translate('searchTo')}
            name="to"
            value={translate('searchAnywhere')}
          />

          <SearchField
            label={translate('searchNight')}
            name="night"
            value={formatShortDay(DEPARTURE_DAY)}
          />

          <ActionButton submitsForm>{translate('searchFind')}</ActionButton>
        </form>
      </Sill>
    </WindowPage>
  );
}
