import type { JSX } from 'react';

const FORMAT = { dateStyle: 'medium', hourCycle: 'h23', timeStyle: 'short' } as const;

interface ExactTimeProps {
  readonly time: string;
}

// The date and the time where the person is.
export function ExactTime({ time }: ExactTimeProps): JSX.Element {
  return <time dateTime={time}>{new Date(time).toLocaleString('en', FORMAT)}</time>;
}
