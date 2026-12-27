import type { MirrorEvent } from '@soba/bridge';

import { PAGE_START } from '@soba/bridge';

import type { MirrorFrame } from './mirror-frame.ts';

import { toMirrorKey } from './mirror-frame.ts';

type MirrorListener = (events: readonly MirrorEvent[]) => void;

// Keeps what the followed person sent of each page since its last whole page. A frame that loads later
// gets it then. A page sends itself again after some thousands of events, so the list has an end.
export class MirrorEvents {
  readonly #events = new Map<string, MirrorEvent[]>();
  readonly #listeners = new Map<string, MirrorListener>();

  public add(frame: MirrorFrame): void {
    const { event } = frame;
    const key = toMirrorKey(frame);
    const earlier = PAGE_START.safeParse(event).success ? [] : (this.#events.get(key) ?? []);

    earlier.push(event);
    this.#events.set(key, earlier);
    this.#listeners.get(key)?.([event]);
  }

  // Returns the end of the watch.
  public watch(key: string, listener: MirrorListener): () => void {
    const events = this.#events.get(key);

    this.#listeners.set(key, listener);

    if (events !== undefined) {
      listener([...events]);
    }

    return () => {
      this.#listeners.delete(key);
    };
  }

  public clear(): void {
    this.#events.clear();
  }
}
