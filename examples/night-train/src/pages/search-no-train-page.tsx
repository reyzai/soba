import type { JSX } from 'react';

import { NightWindows } from '#src/components/night-windows.tsx';
import { translate } from '#src/messages.ts';

import { SearchPage } from './search-page.tsx';

export function SearchNoTrainPage(): JSX.Element {
  return (
    <SearchPage summary={translate('noTrainDescription')} title={translate('noTrainTitle')}>
      <NightWindows />
    </SearchPage>
  );
}
