import type { JSX } from 'react';

import { formatDayAndTime } from './format-day-and-time.ts';

interface CommentTimeProps {
  readonly editedAt: string | null;
  readonly time: string;
}

export function CommentTime({ editedAt, time }: CommentTimeProps): JSX.Element {
  return (
    <span className="shrink-0 text-xs text-muted-foreground">
      <time dateTime={time}>{formatDayAndTime(time)}</time>
      {editedAt !== null && ' (edited)'}
    </span>
  );
}
