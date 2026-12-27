import type { PageMessage } from '@soba/bridge';

import type { RankedState } from './rank-states.ts';
import type { ScreenState } from './screens.ts';

import { closeLoadingLayer, openLoadingLayer } from './loading-layer.ts';
import { isFullView } from './open-page.ts';
import { rankStates } from './rank-states.ts';

// The most pages that the board holds, also when more are in view. Ten take about 4 GB in WebKit.
const PAGE_LIMIT = 10;

const LOADS_AT_ONCE = 4;
const LONGEST_LOAD_MS = 20_000;
const CHECK_EVERY_MS = 60;
const TYPING_PAUSE_MS = 1000;
const LATE_FOCUS_MS = 500;

// The canvas rests this long before a page gives its place to another one.
const REST_MS = 300;

interface RunningLoad {
  readonly frame: HTMLIFrameElement;
  // The element of the card that holds the frame.
  readonly page: HTMLElement | null;
  // Moves on by the time that the board could not load.
  startedAt: number;
  readonly state: ScreenState;
  // The browser slowed the story down for a part of its load, or the server refused its files. So its error
  // can be wrong.
  wasSuspended: boolean;
}

export interface LoadResult {
  // The error of the story. A story that shows its state has none.
  readonly error: string | null;
  readonly frame: HTMLIFrameElement;
  // Why a press failed, also in a second load. The page then shows a state before the one of the story.
  readonly pressError: string | null;
}

type LoadEnd = Omit<Extract<PageMessage, { type: 'load-end' }>, 'type'>;

const LATE_END: LoadEnd = {
  canTakePicture: false,
  error: 'It did not load in 20 seconds.',
  hasMarks: false,
  pressError: null,
};

export interface LoadOptions {
  // Undefined until the canvas has mounted the frame.
  readonly findFrame: (name: string) => HTMLIFrameElement | undefined;
  // False while the server knows the person no longer.
  readonly hasSession: () => boolean;
  // False behind other windows and in a tab in the background.
  readonly isBoardVisible: () => boolean;
  // A partner in the same follow has the state in view.
  readonly isInPartnerView: (name: string) => boolean;
  // Somebody works with the page of the state, also out of view.
  readonly isInUse: (name: string) => boolean;
  // The canvas on the screen.
  readonly measureCanvas: () => DOMRect;
  readonly onEnd: (name: string, result: LoadResult) => void;
  // The states in view that get no page, because the board is full.
  readonly onUnloadedChange: (names: ReadonlySet<string>) => void;
  // The state needs a new frame, because a second load of a frame adds a step to the Back button.
  readonly onUnload: (name: string) => void;
  // The states that the person picked or comments on now. They load before the others.
  readonly readPriorityNames: () => readonly string[];
  readonly signal: AbortSignal;
}

export interface StateLoads {
  // Loads the pages that are new, and those that have another address now. The others stay.
  readonly changeStates: (states: readonly ScreenState[]) => void;
  // Looks at the pages again after a change of the canvas.
  readonly checkSoon: () => void;
  // Looks at the session after a change of the room. Without one, no page loads. Once the person is back, it
  // loads the pages again that had not ended, or that ended at the time limit.
  readonly followSession: () => void;
  // The same after a movement. No page gives up its place before the canvas rests.
  readonly followMovement: () => void;
}

// A person stops to think in the middle of a comment or a text. A pause of the keys does not end it.
function isWriting(): boolean {
  const { activeElement: field } = document;

  return (
    field instanceof HTMLTextAreaElement ||
    (field instanceof HTMLElement && field.isContentEditable)
  );
}

class StateLoader implements StateLoads {
  // The loaded states whose page ended at the time limit.
  readonly #lateNames = new Set<string>();
  readonly #loaded = new Set<string>();
  readonly #options: LoadOptions;
  // The states that load once more after a press failed.
  readonly #retriedNames = new Set<string>();
  readonly #reloadedNames = new Set<string>();
  readonly #running = new Set<RunningLoad>();
  #focusHolder = document.activeElement;
  #hadSession: boolean;
  #unloadedNames: ReadonlySet<string> = new Set();
  #lastInputAt = Number.NEGATIVE_INFINITY;
  #lastUsedFrame: HTMLIFrameElement | null = null;
  #movedAt = Number.NEGATIVE_INFINITY;
  #states: readonly ScreenState[];
  // Null while the board can load.
  #suspendedAt: number | null = null;
  #timer: ReturnType<typeof setInterval> | null = null;

  public constructor(states: readonly ScreenState[], options: LoadOptions) {
    this.#hadSession = options.hasSession();
    this.#options = options;
    this.#states = states;
  }

  public readonly changeStates = (states: readonly ScreenState[]): void => {
    const urls = new Map(states.map(({ name, url }) => [name, url]));

    for (const { name, url } of this.#states) {
      if (urls.get(name) !== url) {
        this.#dropPage(name);
      }
    }

    this.#states = states;
    this.checkSoon();
  };

  public readonly checkSoon = (): void => {
    if (!this.#options.signal.aborted && this.#canLoad) {
      this.#timer ??= setInterval(() => {
        this.#check();
      }, CHECK_EVERY_MS);
    }
  };

  public readonly followMovement = (): void => {
    this.#movedAt = performance.now();
    this.checkSoon();
  };

  public readonly followSession = (): void => {
    const hasSession = this.#options.hasSession();

    if (hasSession === this.#hadSession) {
      return;
    }

    // No page starts without a session, so each of these began before its end. A page can end at its time
    // limit because the server already refused its files.
    if (hasSession) {
      const unendedNames = [...this.#running].map(({ state }) => state.name);

      for (const name of [...unendedNames, ...this.#lateNames]) {
        this.#dropPage(name);
      }
    }

    this.#hadSession = hasSession;
    this.#suspendOrResume();
  };

  public start(): void {
    const { signal } = this.#options;

    globalThis.addEventListener(
      'page-message',
      ({ frame, message }) => {
        const load = [...this.#running].find((candidate) => candidate.frame === frame);

        if (message.type === 'worker-lost') {
          this.#loadAgain(frame);
        } else if (load !== undefined && message.type === 'load-end') {
          this.#endLoad(load, message);
        } else if (load === undefined && message.type === 'input') {
          this.#lastInputAt = performance.now();
          this.#lastUsedFrame = frame;
        }
      },
      { signal },
    );

    // Only a story with presses needs the focus while it loads.
    globalThis.addEventListener(
      'blur',
      () => {
        for (const { frame, state } of this.#running) {
          if (!state.hasPresses) {
            this.#moveFocusSoon(frame, this.#focusHolder);
          }
        }
      },
      { signal },
    );

    globalThis.addEventListener(
      'keydown',
      () => {
        this.#lastInputAt = performance.now();
      },
      { signal },
    );

    document.addEventListener(
      'visibilitychange',
      () => {
        this.#suspendOrResume();
      },
      { signal },
    );

    signal.addEventListener('abort', () => {
      this.#stopChecks();

      for (const { page } of this.#running) {
        closeLoadingLayer(page);
      }
    });

    if (this.#canLoad) {
      this.#startLoads(this.#rankStates());
    }

    this.#suspendOrResume();
  }

  get #canLoad(): boolean {
    return this.#options.isBoardVisible() && this.#options.hasSession();
  }

  #suspendOrResume(): void {
    if (this.#canLoad) {
      this.#resumeLoads();
    } else {
      this.#suspendLoads();
    }
  }

  // Behind other windows, the browser slows the timers of the stories and stops their animations. Without a
  // session, the server gives no file of a story. So no story starts then, and each one that already loads
  // goes on without a time limit.
  #suspendLoads(): void {
    this.#suspendedAt ??= performance.now();
    this.#stopChecks();

    for (const load of this.#running) {
      load.wasSuspended = true;
    }
  }

  #resumeLoads(): void {
    if (this.#suspendedAt !== null) {
      for (const load of this.#running) {
        load.startedAt += performance.now() - this.#suspendedAt;
      }

      this.#suspendedAt = null;
    }

    this.checkSoon();
  }

  #check(): void {
    const { activeElement } = document;

    if (![...this.#running].some(({ frame }) => frame === activeElement)) {
      this.#focusHolder = activeElement;
    }

    for (const load of this.#running) {
      if (performance.now() - load.startedAt > LONGEST_LOAD_MS) {
        this.#endLoad(load, LATE_END);

        if (this.#loaded.has(load.state.name)) {
          this.#lateNames.add(load.state.name);
        }
      }
    }

    if (isWriting()) {
      this.#stopPresses();
    }

    const ranked = this.#rankStates();

    this.#startLoads(ranked);

    if (this.#isMoving) {
      return;
    }

    this.#sendUnloadedNames(ranked);

    if (this.#running.size === 0 && this.#findNext(ranked) === undefined) {
      this.#stopChecks();
    }
  }

  // A story that began before the person writes would take the next keys. It loads again after that.
  #stopPresses(): void {
    for (const { state } of this.#running) {
      if (state.hasPresses && !this.#hasPriority(state)) {
        this.#dropPage(state.name);
      }
    }
  }

  #stopChecks(): void {
    if (this.#timer !== null) {
      clearInterval(this.#timer);
      this.#timer = null;
    }
  }

  get #isFull(): boolean {
    return this.#loaded.size + this.#running.size >= PAGE_LIMIT;
  }

  get #isMoving(): boolean {
    return performance.now() - this.#movedAt < REST_MS;
  }

  #hasPage(state: ScreenState): boolean {
    return (
      this.#loaded.has(state.name) ||
      [...this.#running].some((load) => load.state.name === state.name)
    );
  }

  #hasPriority({ name }: ScreenState): boolean {
    return this.#options.readPriorityNames().includes(name);
  }

  // A person who typed in a page, or opened a menu there, can move away or comment on it. So the page that
  // they used last stays as they left it.
  #isLastUsed(name: string): boolean {
    return this.#lastUsedFrame !== null && this.#options.findFrame(name) === this.#lastUsedFrame;
  }

  #rankStates(): readonly RankedState[] {
    return rankStates(this.#states, {
      ...this.#options,
      hasPage: (state) => this.#hasPage(state),
      isInUse: (name) => this.#isLastUsed(name) || this.#options.isInUse(name),
    });
  }

  #startLoads(ranked: readonly RankedState[]): void {
    let next = this.#findNext(ranked);

    while (next !== undefined && this.#canStart(next, ranked)) {
      if (this.#isFull) {
        this.#dropPage(this.#findLeastNeeded(ranked)?.name);
      }

      this.#startLoad(next);
      next = this.#findNext(ranked);
    }
  }

  // The page in the full view has the keys of the person, and a story with presses would take them. So such a
  // story then loads only when the person asks for it.
  #isDeferred(state: ScreenState): boolean {
    return state.hasPresses && isFullView() && !this.#hasPriority(state);
  }

  // The needed states load first, then the nearest others while there is room. In each group the states
  // without presses go first, after a state that the person picked or comments on.
  #findNext(ranked: readonly RankedState[]): ScreenState | undefined {
    const waiting = ranked
      .slice(0, PAGE_LIMIT)
      .filter(({ state }) => !this.#hasPage(state) && !this.#isDeferred(state));

    const needed = waiting.filter(({ isNeeded }) => isNeeded);
    const group = needed.length === 0 && !this.#isFull ? waiting : needed;

    const next =
      group.find(({ state }) => this.#hasPriority(state)) ??
      group.find(({ state }) => !state.hasPresses) ??
      group[0];

    return next?.state;
  }

  #sendUnloadedNames(ranked: readonly RankedState[]): void {
    const names = new Set(
      ranked
        .slice(PAGE_LIMIT)
        .flatMap(({ isInView, state }) => (isInView && !this.#hasPage(state) ? [state.name] : [])),
    );

    if (names.symmetricDifference(this.#unloadedNames).size > 0) {
      this.#unloadedNames = names;
      this.#options.onUnloadedChange(names);
    }
  }

  #canStart(state: ScreenState, ranked: readonly RankedState[]): boolean {
    const { hasPresses, name } = state;
    const running = [...this.#running];

    if (this.#options.findFrame(name) === undefined || !this.#hasRoom(state, ranked)) {
      return false;
    }

    if (!hasPresses) {
      return running.length < LOADS_AT_ONCE && running.every((load) => !load.state.hasPresses);
    }

    // A thread opens before its page loads, and its field has the focus.
    const isFocusFree = !isWriting() || this.#hasPriority(state);

    // The key that asks for the next slide is no typing.
    const hasPaused = isFullView() || performance.now() - this.#lastInputAt > TYPING_PAUSE_MS;

    return running.length === 0 && isFocusFree && hasPaused;
  }

  // The loaded page that gives its place up first.
  #findLeastNeeded(ranked: readonly RankedState[]): ScreenState | undefined {
    return ranked.slice(PAGE_LIMIT).findLast(({ state }) => this.#loaded.has(state.name))?.state;
  }

  #hasRoom(state: ScreenState, ranked: readonly RankedState[]): boolean {
    const canUnload = !this.#isMoving || this.#hasPriority(state);

    return !this.#isFull || (canUnload && this.#findLeastNeeded(ranked) !== undefined);
  }

  // Ends the load of the page too.
  #dropPage(name: string | undefined): void {
    const load = [...this.#running].find(({ state }) => state.name === name);

    if (load !== undefined) {
      this.#running.delete(load);
      closeLoadingLayer(load.page);
    }

    if (name !== undefined && (this.#loaded.delete(name) || load !== undefined)) {
      this.#lateNames.delete(name);
      this.#options.onUnload(name);
    }
  }

  // The mocked network of the page is gone, and only a new page starts it again. Once is enough: a browser
  // that deletes it again would keep the page loading.
  #loadAgain(frame: HTMLIFrameElement): void {
    const name = this.#states.find((state) => this.#options.findFrame(state.name) === frame)?.name;

    if (name === undefined || this.#reloadedNames.has(name)) {
      return;
    }

    if (!isFullView() && !this.#options.isInUse(name)) {
      this.#reloadedNames.add(name);
      this.#dropPage(name);
      this.checkSoon();
    }
  }

  // A story takes the focus from the search, the sidebar or another page, so the focus goes back there.
  #moveFocus(from: HTMLIFrameElement, to: Element | null): void {
    if (document.activeElement !== from) {
      return;
    }

    from.blur();

    if (to instanceof HTMLElement) {
      to.focus({ preventScroll: true });
    }
  }

  // Inside a `blur` event, the browser still moves the focus to the page. A frame then keeps the keys, also
  // when the document says that another element has the focus.
  #moveFocusSoon(from: HTMLIFrameElement, to: Element | null): void {
    setTimeout(() => {
      this.#moveFocus(from, to);
    }, 0);
  }

  // A dialog of the story can take the focus once more just after the load.
  #returnFocus(frame: HTMLIFrameElement): void {
    const holder = this.#focusHolder;

    this.#moveFocus(frame, holder);

    globalThis.addEventListener(
      'blur',
      () => {
        this.#moveFocusSoon(frame, holder);
      },
      { signal: AbortSignal.timeout(LATE_FOCUS_MS) },
    );
  }

  #startLoad(state: ScreenState): void {
    const frame = this.#options.findFrame(state.name);

    if (frame !== undefined) {
      const page = frame.parentElement;

      this.#running.add({ frame, page, startedAt: performance.now(), state, wasSuspended: false });
      openLoadingLayer(page);
      frame.src = state.url;
    }
  }

  // With the marks of the texts, a press can look for its element for too long on a busy computer. Its story
  // then gets one more load. A press that fails without them fails again.
  #shouldRetry({ state, wasSuspended }: RunningLoad, loadEnd: LoadEnd): boolean {
    const { error, hasMarks, pressError } = loadEnd;

    if (error !== null) {
      return wasSuspended;
    }

    if (pressError === null || !hasMarks || this.#retriedNames.delete(state.name)) {
      return false;
    }

    this.#retriedNames.add(state.name);

    return true;
  }

  #endLoad(load: RunningLoad, loadEnd: LoadEnd): void {
    this.#running.delete(load);
    closeLoadingLayer(load.page);
    this.#returnFocus(load.frame);

    if (this.#shouldRetry(load, loadEnd)) {
      this.#options.onUnload(load.state.name);
      this.checkSoon();

      return;
    }

    const { error, pressError } = loadEnd;

    this.#loaded.add(load.state.name);
    this.#options.onEnd(load.state.name, { error, frame: load.frame, pressError });
  }
}

// Loads the pages that a person needs, and the nearest others, until the person leaves the screen. Four load
// at once. A story with presses needs the one focus of the window. So it loads alone, and it waits while the
// person types, writes a comment or a text, or uses a page in the full view. The timer runs only while a page
// has to load.
export function loadStates(states: readonly ScreenState[], options: LoadOptions): StateLoads {
  const loader = new StateLoader(states, options);

  loader.start();

  return loader;
}
