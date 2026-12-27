import type { JSX } from 'react';

const TIME_FORMAT = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  hour: '2-digit',
  hourCycle: 'h23',
  minute: '2-digit',
  month: 'short',
});

interface CommentTimeProps {
  readonly editedAt: string | null;
  readonly time: string;
}

export function CommentTime({ editedAt, time }: CommentTimeProps): JSX.Element {
  return (
    <span className="shrink-0 text-xs text-muted-foreground">
      <time dateTime={time}>{TIME_FORMAT.format(new Date(time))}</time>
      {editedAt !== null && ' (edited)'}
    </span>
  );
}
