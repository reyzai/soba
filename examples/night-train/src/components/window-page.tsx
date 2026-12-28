import type { JSX, ReactNode } from 'react';

interface WindowPageProps {
  readonly children: ReactNode;
}

/** A page that is one large window: a `FullWindow`, and a `Sill` below it. */
export function WindowPage({ children }: WindowPageProps): JSX.Element {
  return <div className="flex min-h-dvh flex-col bg-panel text-ink">{children}</div>;
}
