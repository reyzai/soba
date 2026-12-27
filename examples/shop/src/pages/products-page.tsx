import type { JSX } from 'react';

import type { Product } from '#src/catalog.ts';

import { EmptyNote } from '#src/components/empty-note.tsx';
import { LoadingProducts } from '#src/components/loading-products.tsx';
import { PageLayout } from '#src/components/page-layout.tsx';
import { ProductList } from '#src/components/product-list.tsx';
import { translate } from '#src/messages.ts';

interface ProductsPageProps {
  // Nothing while the products load.
  readonly products: readonly Product[] | null;
}

export function ProductsPage({ products }: ProductsPageProps): JSX.Element {
  return (
    <PageLayout title={translate('productsTitle')}>
      <p className="-mt-6 text-quiet">{translate('productsDescription')}</p>
      {products === null && <LoadingProducts />}

      {products?.length === 0 && (
        <EmptyNote
          description={translate('productsNoneDescription')}
          title={translate('productsNoneTitle')}
        />
      )}

      {products !== null && products.length > 0 && <ProductList products={products} />}
    </PageLayout>
  );
}
