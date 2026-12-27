import type { Replayer } from '@rrweb/replay';

import type { PageFit, Point, Size } from './fit-page.ts';
import type { MirrorEvent, PagePoint } from './messages.ts';

import { fitPage } from './fit-page.ts';
import { PAGE_SIZE, PAGE_START } from './messages.ts';

interface Replay {
  readonly layer: HTMLElement;
  readonly replayer: Replayer;
}

// The two pages run on two clocks, and a story can hold a `Date` of its own. So each event gets the
// time of this page, from the clock that the replay counts with: it never shows an event that comes
// a part of a millisecond before its time.
function readReplayTime(): number {
  return performance.timeOrigin + performance.now();
}

function openCover(): HTMLElement {
  const cover = document.createElement('div');

  Object.assign(cover.style, {
    background: 'Canvas',
    border: '0',
    height: '100%',
    inset: '0',
    margin: '0',
    maxHeight: 'none',
    maxWidth: 'none',
    overflow: 'hidden',
    padding: '0',
    position: 'fixed',
    width: '100%',
  });

  cover.popover = 'manual';
  document.body.append(cover);
  cover.showPopover();

  return cover;
}

// Shows the page of the followed person over this one. The page below stays as it is. The mirror is
// the content of another person, so rrweb builds it in a frame that runs no script, and the cover
// takes each press.
export class PageMirror {
  #cover: HTMLElement | undefined;
  #fit: PageFit = { scale: 1, x: 0, y: 0 };
  #page: Size | undefined;
  #replay: Replay | undefined;
  readonly #updateFit = (): void => {
    this.#fitReplay();
  };

  public get isShown(): boolean {
    return this.#cover !== undefined;
  }

  // The point and the size of the page that the person sees here: the mirror, or the page itself.
  public readPoint(point: Point): PagePoint {
    const { scale, x, y } = this.#fit;

    return this.#page === undefined
      ? { page: { height: innerHeight, width: innerWidth }, point }
      : { page: this.#page, point: { x: (point.x - x) / scale, y: (point.y - y) / scale } };
  }

  public async show(events: readonly MirrorEvent[]): Promise<void> {
    if (this.#cover === undefined) {
      this.#cover = openCover();
      globalThis.addEventListener('resize', this.#updateFit);
    }

    const cover = this.#cover;
    const { Replayer } = await import('@rrweb/replay');

    for (const event of events) {
      if (PAGE_START.safeParse(event).success) {
        this.#startReplay(Replayer, cover);
      }

      this.#addEvent(event);
    }
  }

  public end(): void {
    globalThis.removeEventListener('resize', this.#updateFit);
    this.#replay?.replayer.destroy();
    this.#cover?.remove();
    this.#cover = undefined;
    this.#page = undefined;
    this.#replay = undefined;
  }

  // Each whole page starts a new replay, because a replay keeps all its events. The earlier one shows
  // until the new page is there.
  #startReplay(ReplayerClass: typeof Replayer, cover: HTMLElement): void {
    const earlier = this.#replay;
    const layer = document.createElement('div');

    Object.assign(layer.style, {
      left: '0',
      position: 'absolute',
      top: '0',
      transformOrigin: '0 0',
    });

    cover.append(layer);

    // A focus in the replay would take the keys of the board.
    const replayer = new ReplayerClass([], {
      liveMode: true,
      mouseTail: false,
      root: layer,
      triggerFocus: false,
    });

    replayer.iframe.style.border = '0';

    // Comes with the first event, and each time the person changes the size of the page.
    replayer.on('resize', (size) => {
      const { data } = PAGE_SIZE.safeParse(size);

      if (data !== undefined) {
        this.#page = data;
        this.#fitReplay();
      }
    });

    replayer.on('fullsnapshot-rebuilded', () => {
      // The library stops the animations of a live page as if it were a stopped film.
      replayer.iframe.contentDocument?.documentElement.classList.remove('rrweb-paused');
      earlier?.replayer.destroy();
      earlier?.layer.remove();
    });

    replayer.startLive(readReplayTime());
    this.#replay = { layer, replayer };
  }

  #addEvent(event: MirrorEvent): void {
    this.#replay?.replayer.addEvent({ ...event, timestamp: readReplayTime() });
  }

  #fitReplay(): void {
    if (this.#page === undefined || this.#replay === undefined) {
      return;
    }

    this.#fit = fitPage(this.#page, { height: innerHeight, width: innerWidth });

    const { scale, x, y } = this.#fit;

    this.#replay.layer.style.transform = `translate(${x}px, ${y}px) scale(${scale})`;
  }
}
