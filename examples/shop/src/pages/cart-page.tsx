import type { JSX } from 'react';

import { useState } from 'react';

import type { CartItem } from '#src/catalog.ts';

import { addUp } from '#src/catalog.ts';
import { ActionButton } from '#src/components/action-button.tsx';
import { CartRow } from '#src/components/cart-row.tsx';
import { EmptyNote } from '#src/components/empty-note.tsx';
import { PageLayout } from '#src/components/page-layout.tsx';
import { formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';

interface CartPageProps {
  readonly initialItems: readonly CartItem[];
}

export function CartPage({ initialItems }: CartPageProps): JSX.Element {
  const [items, setItems] = useState(initialItems);
  const itemCount = items.reduce((total, { count }) => total + count, 0);

  function changeCount(changed: CartItem, count: number): void {
    setItems(
      items.flatMap((item) => {
        if (item !== changed) {
          return item;
        }

        return count === 0 ? [] : { ...item, count };
      }),
    );
  }

  return (
    <PageLayout cartCount={itemCount} title={translate('cartTitle')}>
      {itemCount === 0 ? (
        <EmptyNote
          description={translate('cartEmptyDescription')}
          title={translate('cartEmptyTitle')}
        >
          <ActionButton>{translate('cartSeeProducts')}</ActionButton>
        </EmptyNote>
      ) : (
        <>
          <p className="-mt-6 text-quiet">
            {translate(itemCount === 1 ? 'cartItemsOne' : 'cartItemsOther', { count: itemCount })}
          </p>

          <ul className="divide-y divide-line border-y border-line">
            {items.map((item) => (
              <CartRow
                item={item}
                key={item.product.id}
                onChange={(count) => {
                  changeCount(item, count);
                }}
              />
            ))}
          </ul>

          <div className="flex flex-wrap items-center justify-end gap-6">
            <p className="text-lg font-medium tabular-nums">
              {translate('cartTotal')} {formatPrice(addUp(items))}
            </p>

            <ActionButton>{translate('cartCheckOut')}</ActionButton>
          </div>
        </>
      )}
    </PageLayout>
  );
}
