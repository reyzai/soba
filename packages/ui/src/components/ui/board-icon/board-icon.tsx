import type { JSX } from 'react';

import { cn } from '#lib/utils';

interface BoardIconProps {
  readonly className?: string;
  // The symbol to show when the app does not know the first one.
  readonly fallback?: string | undefined;
  // The name of the icon in SF Symbols.
  readonly symbol: string;
}

// The Mac app draws the symbols of macOS and gives each one as a variable before the page starts. A symbol
// that it does not give leaves an empty box: without a picture, the mask would show the box as a square.
export function BoardIcon({ className, fallback, symbol }: BoardIconProps): JSX.Element {
  const names = fallback === undefined ? [symbol] : [symbol, fallback];

  const picture = names.reduceRight(
    (next, name) => `var(--symbol-${name.replaceAll(/[^\da-z]/giu, '-')}, ${next})`,
    'linear-gradient(transparent, transparent)',
  );

  return (
    <span
      aria-hidden
      className={cn('inline-block size-5 shrink-0 bg-current', className)}
      style={{ mask: `${picture} center / contain no-repeat` }}
    />
  );
}
