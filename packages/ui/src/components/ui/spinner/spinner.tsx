import type { ComponentProps, ReactElement } from 'react';

import { cn } from '#lib/utils';

export function Spinner({
  className,
  label,
  ...props
}: ComponentProps<'svg'> & { label?: string }): ReactElement {
  // It turns before the app gives a symbol, so it is a drawing of its own.
  const icon = (
    <svg
      data-slot="spinner"
      fill="none"
      viewBox="0 0 16 16"
      {...props}
      aria-hidden
      className={cn('size-4 motion-safe:animate-spin', className)}
    >
      <circle
        cx="8"
        cy="8"
        pathLength="100"
        r="6"
        stroke="currentColor"
        strokeDasharray="70 100"
        strokeLinecap="round"
        strokeWidth="2"
      />
    </svg>
  );

  if (label === undefined) {
    return icon;
  }

  return (
    <output aria-label={label} className="contents">
      {icon}
    </output>
  );
}
