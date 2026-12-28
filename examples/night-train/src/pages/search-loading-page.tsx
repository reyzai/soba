import type { JSX } from 'react';

import { LoadingWindows } from '#src/components/loading-windows.tsx';
import { formatShortDay } from '#src/format.ts';
import { DEPARTURE_DAY } from '#src/journeys.ts';
import { translate } from '#src/messages.ts';

import { SearchPage } from './search-page.tsx';

export function SearchLoadingPage(): JSX.Element {
  return (
    <SearchPage
      isLoading
      summary={translate('searchSummary', { day: formatShortDay(DEPARTURE_DAY) })}
      title={translate('loadingTitle')}
    >
      <LoadingWindows />
    </SearchPage>
  );
}
