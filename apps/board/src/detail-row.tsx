import type { JSX, ReactNode } from 'react';

interface DetailRowProps {
  readonly children: ReactNode;
  readonly label: string;
}

// One fact of a group of the settings. The person can copy the value.
export function DetailRow({ children, label }: DetailRowProps): JSX.Element {
  return (
    <dl className="flex items-baseline justify-between gap-4">
      <dt className="shrink-0">{label}</dt>

      <dd className="min-w-0 text-right wrap-anywhere text-muted-foreground select-text">
        {children}
      </dd>
    </dl>
  );
}
