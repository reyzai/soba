import type { JSX } from 'react';

const MS_PER_SECOND = 1000;

const FORMAT = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });
const SHORT_FORMAT = new Intl.RelativeTimeFormat('en', { style: 'narrow' });

// From long to short, in seconds.
const UNITS = [
  { seconds: 604_800, unit: 'week' },
  { seconds: 86_400, unit: 'day' },
  { seconds: 3600, unit: 'hour' },
  { seconds: 60, unit: 'minute' },
] as const;

function toAge(time: string, format: Intl.RelativeTimeFormat): string {
  const seconds = (Date.now() - Date.parse(time)) / MS_PER_SECOND;
  const step = UNITS.find((unit) => seconds >= unit.seconds);

  return step === undefined
    ? 'just now'
    : format.format(-Math.floor(seconds / step.seconds), step.unit);
}

interface PublishTimeProps {
  // Such as `2h ago`, for a narrow row.
  readonly isShort?: boolean;
  readonly time: string;
}

export function PublishTime({ isShort = false, time }: PublishTimeProps): JSX.Element {
  return <time dateTime={time}>{toAge(time, isShort ? SHORT_FORMAT : FORMAT)}</time>;
}
