import type { MirrorEvent } from '@soba/bridge';

import { expect, it } from 'vitest';

import { MirrorEvents } from './mirror-events.ts';
import { toMirrorKey } from './mirror-frame.ts';

const PAGE = { canvas: 'Settings / Members', card: 'Default', viewport: 'desktop' } as const;

const START: MirrorEvent = { data: { height: 1000, width: 1440 }, timestamp: 1, type: 4 };
const WHOLE_PAGE: MirrorEvent = { data: {}, timestamp: 2, type: 2 };
const CHANGE: MirrorEvent = { data: {}, timestamp: 3, type: 3 };

function sendEvents(mirror: MirrorEvents, events: readonly MirrorEvent[]): void {
  for (const event of events) {
    mirror.add({ ...PAGE, event });
  }
}

function watchPage(mirror: MirrorEvents): readonly MirrorEvent[] {
  const shown: MirrorEvent[] = [];

  mirror.watch(toMirrorKey(PAGE), (events) => {
    shown.push(...events);
  });

  return shown;
}

it('gives a frame that loads later the page and each event after it', () => {
  const mirror = new MirrorEvents();

  sendEvents(mirror, [START, WHOLE_PAGE, CHANGE]);

  const shown = watchPage(mirror);

  expect(shown).toStrictEqual([START, WHOLE_PAGE, CHANGE]);

  sendEvents(mirror, [CHANGE]);

  expect(shown).toStrictEqual([START, WHOLE_PAGE, CHANGE, CHANGE]);
});

it('drops the earlier events when the whole page comes again', () => {
  const mirror = new MirrorEvents();

  sendEvents(mirror, [START, WHOLE_PAGE, CHANGE, START]);

  expect(watchPage(mirror)).toStrictEqual([START]);
});
