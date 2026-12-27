import type { JSX } from 'react';

import type { Product } from '#src/catalog.ts';

interface ProductPictureProps {
  readonly product: Product;
}

export function ProductPicture({ product: { hue } }: ProductPictureProps): JSX.Element {
  return (
    <svg aria-hidden className="block w-full rounded-2xl" viewBox="0 0 120 90">
      <rect fill={`oklch(0.88 0.05 ${hue})`} height="90" width="120" />
      <circle cx="60" cy="40" fill={`oklch(0.62 0.12 ${hue})`} r="22" />
      <rect fill={`oklch(0.45 0.09 ${hue})`} height="8" rx="4" width="56" x="32" y="66" />
    </svg>
  );
}
