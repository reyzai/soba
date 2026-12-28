import type { JSX } from 'react';

interface TicketPlaceProps {
  readonly children: string;
  readonly label: string;
}

export function TicketPlace({ children, label }: TicketPlaceProps): JSX.Element {
  return (
    <div>
      <dt className="text-base opacity-80">{label}</dt>
      <dd className="text-6xl font-semibold tracking-tight tabular-nums xl:text-7xl">{children}</dd>
    </div>
  );
}
