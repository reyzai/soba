import type { JSX } from 'react';

import type { Order } from '#src/orders.ts';

import { addUp } from '#src/catalog.ts';
import { EmptyNote } from '#src/components/empty-note.tsx';
import { PageLayout } from '#src/components/page-layout.tsx';
import { PageLink } from '#src/components/page-link.tsx';
import { formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';
import { STATUS_NAMES } from '#src/orders.ts';

interface OrdersPageProps {
  readonly orders: readonly Order[];
}

export function OrdersPage({ orders }: OrdersPageProps): JSX.Element {
  return (
    <PageLayout title={translate('ordersTitle')}>
      {orders.length === 0 ? (
        <EmptyNote
          description={translate('ordersNoneDescription')}
          title={translate('ordersNoneTitle')}
        />
      ) : (
        <ul className="divide-y divide-line border-y border-line">
          {orders.map(({ items, number, status }) => (
            <li key={number}>
              <PageLink className="flex flex-wrap items-baseline gap-x-6 gap-y-1 py-5" page="order">
                <span className="flex-1 font-medium">{translate('orderTitle', { number })}</span>
                <span className="text-quiet">{translate(STATUS_NAMES[status])}</span>
                <span className="tabular-nums">{formatPrice(addUp(items))}</span>
              </PageLink>
            </li>
          ))}
        </ul>
      )}
    </PageLayout>
  );
}
