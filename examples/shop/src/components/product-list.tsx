import type { JSX } from 'react';

import type { Product } from '#src/catalog.ts';

import { PageLink } from '#src/components/page-link.tsx';
import { ProductPicture } from '#src/components/product-picture.tsx';
import { formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';

interface ProductListProps {
  readonly products: readonly Product[];
}

export function ProductList({ products }: ProductListProps): JSX.Element {
  return (
    <ul className="grid grid-cols-2 gap-6 sm:grid-cols-3">
      {products.map((product) => (
        <li key={product.id}>
          <PageLink className="flex flex-col gap-3" page="product">
            <ProductPicture product={product} />

            <span className="flex flex-wrap justify-between gap-x-4 font-medium">
              {translate(product.nameKey)}
              <span className="text-quiet tabular-nums">{formatPrice(product.price)}</span>
            </span>
          </PageLink>
        </li>
      ))}
    </ul>
  );
}
