import { beforeEach, expect, it } from 'vitest';

import type { MirrorEvent } from './messages.ts';
import type { Recording } from './start-recording.ts';

import { PageRecorder } from './page-recorder.ts';

const WHOLE_PAGE: MirrorEvent = { data: {}, timestamp: 0, type: 2 };

let events: MirrorEvent[] = [];
let openRecordings = 0;
let recorder: PageRecorder;

// A real recording needs the layout of a browser. This one sends the whole page at its start.
async function startRecording(sendEvent: (event: MirrorEvent) => void): Promise<Recording> {
  await Promise.resolve();

  openRecordings += 1;
  sendEvent(WHOLE_PAGE);

  return {
    sendWholePage: () => {
      sendEvent(WHOLE_PAGE);
    },
    stop: () => {
      openRecordings -= 1;
    },
  };
}

beforeEach(() => {
  events = [];
  openRecordings = 0;

  recorder = new PageRecorder({
    startRecording,
    sendEvent: (event): void => {
      events.push(event);
    },
  });
});

it('sends a used page from the moment somebody follows', async () => {
  await recorder.markUsed();

  expect(events).toStrictEqual([]);

  await recorder.setFollowers(['bob']);

  expect(events).toStrictEqual([WHOLE_PAGE]);
});

it('sends no page that its person only passes', async () => {
  await recorder.setFollowers(['bob']);

  expect(events).toStrictEqual([]);

  await recorder.markUsed();

  expect(events).toStrictEqual([WHOLE_PAGE]);
});

it('sends the whole page again for a new follower only', async () => {
  await recorder.markUsed();
  await recorder.setFollowers(['bob']);
  await recorder.setFollowers(['bob', 'carol']);

  expect(events).toHaveLength(2);

  await recorder.setFollowers(['carol']);

  expect(events).toHaveLength(2);
  expect(openRecordings).toBe(1);
});

it('ends the recording when the last follower leaves', async () => {
  await recorder.markUsed();
  await recorder.setFollowers(['bob']);
  await recorder.setFollowers([]);

  expect(openRecordings).toBe(0);
});
