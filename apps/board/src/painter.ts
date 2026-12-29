import type { PagePicture } from '@soba/bridge';

import type { PainterMessage, PaintMessage, PaintRequest } from './painter-messages.ts';

import { ExternalStore } from './external-store.ts';
import { PAINTER_CHANNEL } from './painter-messages.ts';

const CHANGE_EVENT = 'change-painter';

const PAINTS_AT_ONCE = 2;

// WebKit keeps a part of the memory of each page that is gone. A new painter begins with none.
const BATCHES_OF_PAINTER = 2;

// A page can rest too late on a busy computer, so it gets one more turn.
const MOST_PAINTS = 2;

const CHECK_DELAY_MS = 200;
const IDLE_MS = 2000;

// The painter gives each page up long before this.
const LONGEST_SILENCE_MS = 45_000;

// After this many painters without a word, the board shows its pages as it does without one.
const MOST_SILENT_PAINTERS = 2;

declare global {
  interface WindowEventMap {
    // The app opens a new painter, or ends the open one.
    [CHANGE_EVENT]: CustomEvent<boolean>;
  }
}

export interface PaintJob extends Omit<PaintRequest, 'anchors'> {
  readonly card: string;
  // The story takes the focus, so its page loads alone.
  readonly hasPresses: boolean;
  // Where the comments are can change until the painter begins.
  readonly listAnchors: () => PaintRequest['anchors'];
  readonly save: (picture: PagePicture) => void;
}

interface PainterState {
  readonly isBroken: boolean;
  // The jobs whose page gives no right picture. These pages show themselves on the board.
  readonly refusedIds: ReadonlySet<string>;
}

// An app of an earlier version has no painter, and a browser neither.
function hasPainter(): boolean {
  return document.documentElement.dataset['painter'] !== undefined;
}

// How far each card is from the middle of the window. A card that is more than one window away has no place here.
function measureDistances(): ReadonlyMap<string, number> {
  const cards = [...document.querySelectorAll<HTMLElement>('[data-card-name]')];

  return new Map(
    cards.flatMap((card) => {
      const { height, width, x, y } = card.getBoundingClientRect();

      const isNear =
        x < innerWidth * 2 &&
        x + width > -innerWidth &&
        y < innerHeight * 2 &&
        y + height > -innerHeight;

      const distance = Math.hypot(x + (width - innerWidth) / 2, y + (height - innerHeight) / 2);

      return isNear ? [[card.dataset['cardName'] ?? '', distance] as const] : [];
    }),
  );
}

// Gets the pictures of the pages from the painter. The Mac app runs it in a web view of its own, with its own process
// and its own memory, so the board loads no page only for a picture.
class Painter {
  #batchCount = 0;
  #channel: BroadcastChannel | null = null;
  #checkTimer: ReturnType<typeof setTimeout> | undefined;
  #idleTimer: ReturnType<typeof setTimeout> | undefined;
  #isOpen = false;
  #isReady = false;
  #jobs: readonly PaintJob[] = [];
  readonly #paintCounts = new Map<string, number>();
  readonly #running = new Map<string, PaintJob>();
  #silenceTimer: ReturnType<typeof setTimeout> | undefined;
  #silentCount = 0;
  readonly #store = new ExternalStore<PainterState>({ isBroken: false, refusedIds: new Set() });

  public readonly subscribe = this.#store.subscribe;

  public get state(): PainterState {
    return this.#store.state;
  }

  public get isAvailable(): boolean {
    return hasPainter() && !this.state.isBroken;
  }

  // Says which pictures the canvas needs now.
  public show(jobs: readonly PaintJob[]): void {
    const ids = new Set(jobs.map(({ id }) => id));

    for (const id of this.#paintCounts.keys()) {
      if (!ids.has(id) && !this.#running.has(id)) {
        this.#paintCounts.delete(id);
      }
    }

    this.#jobs = jobs;
    this.#refuseJobs();
    this.checkSoon();
  }

  // Looks again after a movement of the canvas.
  public readonly checkSoon = (): void => {
    if (this.isAvailable && (this.#jobs.length > 0 || this.#isOpen)) {
      this.#checkTimer ??= setTimeout(this.#check, CHECK_DELAY_MS);
    }
  };

  // Behind other windows, a page gets no frames.
  readonly #check = (): void => {
    clearTimeout(this.#checkTimer);
    this.#checkTimer = undefined;

    if (this.#running.size > 0 || document.visibilityState === 'hidden') {
      return;
    }

    const batch = this.#findBatch();

    clearTimeout(this.#idleTimer);

    if (batch.length === 0) {
      this.#idleTimer = setTimeout(this.close, IDLE_MS);
    } else if (!this.#isOpen || this.#batchCount >= BATCHES_OF_PAINTER) {
      this.#open();
    } else if (this.#isReady) {
      this.#send(batch);
    }
  };

  public readonly close = (): void => {
    clearTimeout(this.#idleTimer);
    clearTimeout(this.#silenceTimer);

    if (this.#isOpen) {
      this.#isOpen = false;
      this.#isReady = false;
      this.#running.clear();
      globalThis.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: false }));
    }
  };

  #open(): void {
    if (this.#channel === null) {
      this.#channel = new BroadcastChannel(PAINTER_CHANNEL);
      this.#channel.addEventListener('message', this.#takeMessage);
      document.addEventListener('visibilitychange', this.checkSoon);
      globalThis.addEventListener('pagehide', this.close);
    }

    this.#batchCount = 0;
    this.#isOpen = true;
    this.#isReady = false;
    this.#waitForWord();
    globalThis.dispatchEvent(new CustomEvent(CHANGE_EVENT, { detail: true }));
  }

  #findBatch(): readonly PaintJob[] {
    const distances = measureDistances();

    const [first, ...others] = this.#jobs
      .filter(({ card, id }) => distances.has(card) && this.#countPaints(id) < MOST_PAINTS)
      .toSorted((one, other) => (distances.get(one.card) ?? 0) - (distances.get(other.card) ?? 0));

    if (first === undefined) {
      return [];
    }

    return first.hasPresses
      ? [first]
      : [first, ...others.filter(({ hasPresses }) => !hasPresses).slice(0, PAINTS_AT_ONCE - 1)];
  }

  #countPaints(id: string): number {
    return this.#paintCounts.get(id) ?? 0;
  }

  #send(batch: readonly PaintJob[]): void {
    this.#batchCount += 1;
    this.#isReady = false;

    for (const job of batch) {
      this.#paintCounts.set(job.id, this.#countPaints(job.id) + 1);
      this.#running.set(job.id, job);
    }

    const requests = batch.map(
      ({ card: _card, hasPresses: _hasPresses, listAnchors, save: _save, ...request }) => ({
        ...request,
        anchors: listAnchors(),
      }),
    );

    this.#channel?.postMessage({ requests, type: 'paint' } satisfies PaintMessage);
    this.#waitForWord();
  }

  readonly #takeMessage = ({ data }: MessageEvent<PainterMessage>): void => {
    if (!this.#isOpen) {
      return;
    }

    this.#silentCount = 0;

    if (data.type === 'ready') {
      this.#isReady = true;
      this.#running.clear();
      clearTimeout(this.#silenceTimer);
      this.#check();

      return;
    }

    const job = this.#running.get(data.id);

    this.#running.delete(data.id);
    this.#waitForWord();

    if (data.picture === null) {
      this.#refuseJobs();
    } else {
      job?.save(data.picture);
    }
  };

  #waitForWord(): void {
    clearTimeout(this.#silenceTimer);
    this.#silenceTimer = setTimeout(this.#endSilence, LONGEST_SILENCE_MS);
  }

  // The process of the painter can end, for example when the Mac needs its memory.
  readonly #endSilence = (): void => {
    if (document.visibilityState === 'hidden') {
      this.#waitForWord();

      return;
    }

    this.#silentCount += 1;
    this.close();

    if (this.#silentCount >= MOST_SILENT_PAINTERS) {
      this.#store.update({ ...this.state, isBroken: true });
    } else {
      this.#refuseJobs();
      this.#check();
    }
  };

  // A job that is still here after its last turn has no picture that fits.
  #refuseJobs(): void {
    const refusedIds = new Set(
      this.#jobs.flatMap(({ id }) =>
        this.#countPaints(id) >= MOST_PAINTS && !this.#running.has(id) ? [id] : [],
      ),
    );

    if (refusedIds.symmetricDifference(this.state.refusedIds).size > 0) {
      this.#store.update({ ...this.state, refusedIds });
    }
  }
}

export const painter = new Painter();
