import type { JSX } from 'react';

import type { Order } from '#src/orders.ts';

import { addUp } from '#src/catalog.ts';
import { PageLayout } from '#src/components/page-layout.tsx';
import { formatDate, formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';
import { STATUS_NAMES } from '#src/orders.ts';

interface OrderPageProps {
  readonly order: Order;
}

export function OrderPage({
  order: { arrivesOn, items, number, status },
}: OrderPageProps): JSX.Element {
  return (
    <PageLayout title={translate('orderTitle', { number })}>
      {status === 'paid' && <p className="-mt-6 text-quiet">{translate('orderThanks')}</p>}

      <section className="flex flex-col gap-4 rounded-2xl border border-line bg-surface p-6">
        <h2 className="text-lg font-medium">{translate(STATUS_NAMES[status])}</h2>
        <p className="text-quiet">{translate('orderArrives', { date: formatDate(arrivesOn) })}</p>

        <ul className="divide-y divide-line border-y border-line">
          {items.map(({ count, product }) => (
            <li className="flex justify-between gap-4 py-3" key={product.id}>
              <span>
                {count} × {translate(product.nameKey)}
              </span>

              <span className="tabular-nums">{formatPrice(count * product.price)}</span>
            </li>
          ))}
        </ul>

        <p className="flex justify-between font-medium tabular-nums">
          {translate('cartTotal')}
          <span>{formatPrice(addUp(items))}</span>
        </p>
      </section>
    </PageLayout>
  );
}
