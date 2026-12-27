import type { JSX, ReactNode } from 'react';

import { PageLink } from '#src/components/page-link.tsx';
import { translate } from '#src/messages.ts';

interface PageLayoutProps {
  readonly cartCount?: number;
  readonly children: ReactNode;
  readonly title: string;
}

export function PageLayout({ cartCount = 0, children, title }: PageLayoutProps): JSX.Element {
  return (
    <div className="flex min-h-dvh flex-col">
      <header className="border-b border-line bg-surface">
        <nav className="mx-auto flex w-full max-w-5xl items-center gap-6 px-6 py-4 text-sm">
          <PageLink className="text-lg font-semibold" page="products">
            {translate('shopName')}
          </PageLink>

          <PageLink className="text-quiet hover:text-ink" page="products">
            {translate('navigationProducts')}
          </PageLink>

          <PageLink className="text-quiet hover:text-ink" page="orders">
            {translate('navigationOrders')}
          </PageLink>

          <PageLink className="ml-auto flex items-center gap-2 font-medium" page="cart">
            {translate('navigationCart')}

            {cartCount > 0 && (
              <span className="grid size-5 place-items-center rounded-full bg-action text-xs text-on-action tabular-nums">
                {cartCount}
              </span>
            )}
          </PageLink>
        </nav>
      </header>

      <main className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-8 px-6 py-10">
        <h1 className="text-3xl font-semibold tracking-tight text-balance">{title}</h1>
        {children}
      </main>
    </div>
  );
}
