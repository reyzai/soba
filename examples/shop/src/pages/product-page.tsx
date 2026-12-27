import type { JSX } from 'react';

import { useState } from 'react';

import type { Product } from '#src/catalog.ts';

import { ActionButton } from '#src/components/action-button.tsx';
import { PageLayout } from '#src/components/page-layout.tsx';
import { ProductPicture } from '#src/components/product-picture.tsx';
import { formatPrice } from '#src/format.ts';
import { m } from '#src/paraglide/messages.js';

interface ProductPageProps {
  readonly isSoldOut?: boolean;
  readonly product: Product;
}

export function ProductPage({ isSoldOut = false, product }: ProductPageProps): JSX.Element {
  const [cartCount, setCartCount] = useState(0);

  return (
    <PageLayout cartCount={cartCount} title={product.readName()}>
      <div className="grid items-start gap-8 sm:grid-cols-2">
        <ProductPicture product={product} />

        <div className="flex flex-col items-start gap-4">
          <p className="text-2xl tabular-nums">{formatPrice(product.price)}</p>
          <p className="text-quiet">{m.productDescription()}</p>
          <p className="font-medium">{isSoldOut ? m.productSoldOut() : m.productInStock()}</p>
          {isSoldOut && <ActionButton>{m.productTellMe()}</ActionButton>}

          {!isSoldOut && (
            <ActionButton
              onClick={() => {
                setCartCount(cartCount + 1);
              }}
            >
              {m.productAddToCart()}
            </ActionButton>
          )}
        </div>
      </div>
    </PageLayout>
  );
}
