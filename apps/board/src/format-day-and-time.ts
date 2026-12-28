const FORMAT = new Intl.DateTimeFormat('en', {
  day: 'numeric',
  hour: '2-digit',
  hourCycle: 'h23',
  minute: '2-digit',
  month: 'short',
});

// Where the person is, such as "Dec 29, 23:05".
export function formatDayAndTime(time: string): string {
  return FORMAT.format(new Date(time));
}
