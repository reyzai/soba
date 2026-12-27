import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import { Throttle } from './throttle.ts';

const INTERVAL_MS = 60;

let points: Throttle<string>;
let sent: string[] = [];

beforeEach(() => {
  vi.useFakeTimers();
  sent = [];

  points = new Throttle(INTERVAL_MS, (value: string) => {
    sent.push(value);
  });
});

afterEach(() => {
  vi.useRealTimers();
});

it('sends the first value at once and the last one after the interval', () => {
  points.send('first');
  points.send('second');
  points.send('third');

  expect(sent).toStrictEqual(['first']);

  vi.advanceTimersByTime(INTERVAL_MS);

  expect(sent).toStrictEqual(['first', 'third']);
});

it('waits the interval again after a late value', () => {
  points.send('first');
  points.send('second');
  vi.advanceTimersByTime(INTERVAL_MS);
  points.send('third');

  expect(sent).toStrictEqual(['first', 'second']);

  vi.advanceTimersByTime(INTERVAL_MS);

  expect(sent).toStrictEqual(['first', 'second', 'third']);
});

it('sends no value that waits when it is cancelled', () => {
  points.send('first');
  points.send('second');
  points.cancel();
  vi.advanceTimersByTime(INTERVAL_MS);

  expect(sent).toStrictEqual(['first']);
});
