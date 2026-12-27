import type { JSX } from 'react';

import { m } from '#src/paraglide/messages.js';

const PLACEHOLDERS = ['first', 'second', 'third', 'fourth', 'fifth', 'sixth'];

export function LoadingProducts(): JSX.Element {
  return (
    <output className="grid grid-cols-2 gap-6 sm:grid-cols-3">
      <span className="sr-only">{m.productsLoading()}</span>

      {PLACEHOLDERS.map((name) => (
        <span className="aspect-4/3 rounded-2xl bg-line motion-safe:animate-pulse" key={name} />
      ))}
    </output>
  );
}
