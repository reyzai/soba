import type { JSX } from 'react';

import { formatPrice } from '#src/format.ts';
import { translate } from '#src/messages.ts';

const OFFERS = [
  { descriptionKey: 'offerBerthDescription', extra: 0, nameKey: 'offerBerth' },
  { descriptionKey: 'offerCabinDescription', extra: 60, nameKey: 'offerCabin' },
  { descriptionKey: 'offerShowerDescription', extra: 130, nameKey: 'offerShower' },
] as const;

interface CabinOffersProps {
  readonly isSoldOut: boolean;
  readonly price: number;
}

export function CabinOffers({ isSoldOut, price }: CabinOffersProps): JSX.Element {
  return (
    <ul className="flex flex-col divide-y divide-line border-y border-line">
      {OFFERS.map(({ descriptionKey, extra, nameKey }) => (
        <li
          className={`flex items-center justify-between gap-4 py-3.5 ${isSoldOut ? 'text-quiet' : ''}`}
          key={nameKey}
        >
          <div>
            <p className="text-lg font-semibold">{translate(nameKey)}</p>
            <p className="text-quiet">{translate(descriptionKey)}</p>
          </div>

          <p className="text-xl font-semibold tabular-nums">
            {isSoldOut ? translate('offerGone') : formatPrice(price + extra)}
          </p>
        </li>
      ))}
    </ul>
  );
}
