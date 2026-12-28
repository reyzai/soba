import type { JSX, ReactNode } from 'react';

import { PageHeader } from '#src/components/page-header.tsx';
import { PageLink } from '#src/components/page-link.tsx';
import { translate } from '#src/messages.ts';

interface SearchPageProps {
  readonly children: ReactNode;
  readonly isLoading?: boolean;
  readonly summary: string;
  readonly title: string;
}

export function SearchPage({
  children,
  isLoading = false,
  summary,
  title,
}: SearchPageProps): JSX.Element {
  return (
    <div className="min-h-dvh overflow-x-clip">
      <PageHeader />

      <main aria-busy={isLoading} className="px-5 pb-8 md:px-10 xl:px-14">
        <div className="flex flex-col gap-3 pt-2 pb-6 md:flex-row md:items-end md:justify-between md:gap-10 md:pb-8">
          <h1 className="text-4xl font-semibold tracking-tight text-balance md:text-5xl">
            {title}
          </h1>

          <p className="flex flex-wrap gap-x-4 gap-y-1 text-lg">
            <span className="text-quiet">{summary}</span>

            <PageLink className="font-semibold underline underline-offset-4" page="search">
              {translate('searchChange')}
            </PageLink>
          </p>
        </div>

        {children}
      </main>
    </div>
  );
}
