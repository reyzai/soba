import type { JSX } from 'react';

import { translate } from '#src/messages.ts';

import { DormerMark } from './dormer-mark.tsx';
import { PageLink } from './page-link.tsx';

export function PageHeader(): JSX.Element {
  return (
    <header className="relative z-10 flex items-center gap-6 px-5 py-4 md:gap-8 md:px-10 md:py-6 xl:px-14">
      <PageLink className="flex items-center gap-2.5 text-xl font-semibold" page="search">
        <DormerMark />
        {translate('appName')}
      </PageLink>

      <nav className="ml-auto flex items-center gap-5 font-medium md:gap-8">
        <PageLink className="hidden hover:underline sm:block" page="search">
          {translate('navigationSearch')}
        </PageLink>

        <PageLink className="hover:underline" page="trips">
          {translate('navigationTrips')}
        </PageLink>
      </nav>
    </header>
  );
}
