import type { JSX } from 'react';

interface TicketTimeProps {
  readonly city: string;
  readonly isArrival?: boolean;
  readonly newTime?: string | undefined;
  readonly time: string;
}

export function TicketTime({
  city,
  isArrival = false,
  newTime,
  time,
}: TicketTimeProps): JSX.Element {
  return (
    <p className={`flex flex-col font-semibold tabular-nums ${isArrival ? 'items-end' : ''}`}>
      <span className="text-lg md:text-2xl">{city}</span>
      {newTime !== undefined && <s className="text-lg font-normal md:text-2xl">{time}</s>}
      <span className="text-4xl leading-tight md:text-6xl">{newTime ?? time}</span>
    </p>
  );
}
