import type { JSX } from 'react';

import { JourneyWindows } from '#src/components/journey-windows.tsx';
import { formatShortDay } from '#src/format.ts';
import { DEPARTURE_DAY, JOURNEYS } from '#src/journeys.ts';
import { translate } from '#src/messages.ts';

import { SearchPage } from './search-page.tsx';

export function SearchResultsPage(): JSX.Element {
  return (
    <SearchPage
      summary={translate('searchSummary', { day: formatShortDay(DEPARTURE_DAY) })}
      title={translate('resultsTitle', { city: translate('cityBerlin') })}
    >
      <JourneyWindows journeys={JOURNEYS} />
    </SearchPage>
  );
}
