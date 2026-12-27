import type { JSX } from 'react';

import type { CartItem } from '#src/catalog.ts';

import { ProductPicture } from '#src/components/product-picture.tsx';
import { formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';

const STEP_BUTTON =
  'grid size-8 place-items-center rounded-full border border-line hover:bg-line focus-visible:outline-2';

interface CartRowProps {
  readonly item: CartItem;
  readonly onChange: (count: number) => void;
}

export function CartRow({ item: { count, product }, onChange }: CartRowProps): JSX.Element {
  return (
    <li className="flex items-center gap-4 py-4">
      <div className="w-20 shrink-0">
        <ProductPicture product={product} />
      </div>

      <span className="flex-1 font-medium">{translate(product.nameKey)}</span>

      <button
        aria-label={translate('cartRemoveOne', { product: translate(product.nameKey) })}
        className={STEP_BUTTON}
        onClick={() => {
          onChange(count - 1);
        }}
        type="button"
      >
        −
      </button>

      <span className="tabular-nums">{count}</span>

      <button
        aria-label={translate('cartAddOne', { product: translate(product.nameKey) })}
        className={STEP_BUTTON}
        onClick={() => {
          onChange(count + 1);
        }}
        type="button"
      >
        +
      </button>

      <span className="w-24 text-right tabular-nums">{formatPrice(count * product.price)}</span>
    </li>
  );
}
