import type { PageMessage } from '@soba/bridge';

import type { PageNeeds } from './page-needs.ts';
import type { ScreenState } from './screens.ts';

import { closeLoadingLayer, openLoadingLayer } from './loading-layer.ts';
import { findOpenPage, isFullView } from './open-page.ts';
import { PageDraws } from './page-draws.ts';
import { sendToPage } from './page-messages.ts';
import { findPageNeeds } from './page-needs.ts';
import { WokenPages } from './woken-pages.ts';

// The pages show themselves as soon as they can, and draw their pictures later. A page that the person waits for
// loads beside the others.
const LOADS_AT_ONCE = 2;

// A page can rest too late on a busy computer, so it gets one more turn. After that it stays, because no picture
// shows it.
const MOST_DRAWS = 2;

const LONGEST_LOAD_MS = 20_000;
const CHECK_EVERY_MS = 60;
const PAUSE_MS = 1000;

// No page starts to load in the middle of a scroll or a movement of the pointer. In WebKit the pages share the thread
// of the board, so the next turn of the wheel would wait for the load.
const INPUT_REST_MS = 400;
const INPUT_EVENTS = ['keydown', 'pointerdown', 'pointermove', 'wheel'];
const LATE_FOCUS_MS = 500;

// Behind other windows for this long, the board also gives up the pages that nobody changed.
const LONG_ABSENCE_MS = 60_000;

// The canvas rests this long before a page gives its place to another one.
const REST_MS = 300;

interface DrawCount {
  readonly count: number;
  readonly drawKey: string;
}

interface RunningLoad {
  // What the page told at the end of its story, while the picture still stands in its place.
  end: LoadEnd | null;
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
  // A number while the page has its turn, so the board can ask it for a picture. One turn can end and the next one
  // begin before React draws, so each turn has another number.
  readonly drawTurn: number | null;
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

// `old` is a picture of an earlier version, or with another text than the page would show. `reading` ends soon.
export type PictureState = 'none' | 'old' | 'reading' | 'shown';

export interface LoadOptions {
  // Undefined until the canvas has mounted the frame.
  readonly findFrame: (name: string) => HTMLIFrameElement | undefined;
  // The Mac app draws the pictures away from the board, so no page of the board draws itself.
  readonly hasPainter: () => boolean;
  // False while the server knows the person no longer.
  readonly hasSession: () => boolean;
  // False behind other windows and in a tab in the background.
  readonly isBoardVisible: () => boolean;
  // A partner in the same follow has the state in view.
  readonly isInPartnerView: (name: string) => boolean;
  // Somebody works with the page of the state, also out of view.
  readonly isInUse: (name: string) => boolean;
  // The zoom shows the page larger than its picture.
  readonly isLargerThanPicture: (name: string) => boolean;
  // The canvas on the screen.
  readonly measureCanvas: () => DOMRect;
  // The turn of the page to draw its picture begins with a new number, and ends with null.
  readonly onDrawChange: (name: string, drawTurn: number | null) => void;
  readonly onEnd: (name: string, result: LoadResult) => void;
  // The page went to another address, where no story is.
  readonly onLeave: () => void;
  // The states in view that get no page, because the board is full.
  readonly onUnloadedChange: (names: ReadonlySet<string>) => void;
  // The state needs a new frame, because a second load of a frame adds a step to the Back button.
  readonly onUnload: (name: string) => void;
  // The states that the person picked or comments on now. They load before the others.
  readonly readPriorityNames: () => readonly string[];
  readonly readPicture: (name: string) => PictureState;
  // What the right picture of the state shows. After a change of it, the page can draw itself again.
  readonly readDrawKey: (name: string) => string;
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
  // Loads the page of a picture, and keeps it. After a press, the page also keeps the focus.
  readonly wake: (name: string, reason: WakeReason) => void;
}

export type WakeReason = 'point' | 'press';

// The field of a comment or a text that has the keys of the person.
function findOpenField(): HTMLElement | undefined {
  const { activeElement: field } = document;

  return field instanceof HTMLTextAreaElement ||
    (field instanceof HTMLElement && field.isContentEditable)
    ? field
    : undefined;
}

// A person stops to think in the middle of a comment or a text. A pause of the keys does not end it.
function isWriting(): boolean {
  return findOpenField() !== undefined;
}

// The field of a thread takes the focus as soon as the thread opens, also for a person who only reads.
function hasStartedText(): boolean {
  const field = findOpenField();
  const text = field instanceof HTMLTextAreaElement ? field.value : field?.textContent;

  return text !== undefined && text !== '';
}

class StateLoader implements StateLoads {
  // Runs while other windows cover the board.
  #absenceTimer: ReturnType<typeof setTimeout> | undefined;
  // A page of this canvas gave a picture, so the others in view get theirs too.
  #canTakePictures = false;
  // The loaded states whose page can draw itself. The one that had no turn for the longest time stands first.
  readonly #drawableNames = new Set<string>();
  // How many turns each page had for one picture.
  readonly #drawCounts = new Map<string, DrawCount>();
  readonly #draws: PageDraws;
  // The loaded states whose page ended at the time limit.
  readonly #lateNames = new Set<string>();
  readonly #loaded = new Set<string>();
  // The frames whose story has all of its files.
  readonly #filledFrames = new WeakSet<HTMLIFrameElement>();
  readonly #options: LoadOptions;
  // The states that load once more after a press failed.
  readonly #retriedNames = new Set<string>();
  readonly #reloadedNames = new Set<string>();
  readonly #running = new Set<RunningLoad>();
  #focusHolder = document.activeElement;
  #hadSession: boolean;
  // The board held as many pages as it can since it last came to rest.
  #wasFull = false;
  #unloadedNames: ReadonlySet<string> = new Set();
  #lastInputAt = Number.NEGATIVE_INFINITY;
  #isLongAway = false;
  #movedAt = Number.NEGATIVE_INFINITY;
  #states: readonly ScreenState[];
  // Null while the board can load.
  #suspendedAt: number | null = null;
  #timer: ReturnType<typeof setInterval> | null = null;
  // The state whose picture took a press. Its page keeps the focus that it takes.
  #pressedName: string | null = null;
  readonly #woken = new WokenPages();

  public constructor(states: readonly ScreenState[], options: LoadOptions) {
    this.#draws = new PageDraws(options);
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

  public readonly wake = (name: string, reason: WakeReason): void => {
    if (reason === 'press') {
      this.#pressedName = name;
      this.#woken.touch(name);
    } else {
      this.#woken.wake(name);
    }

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
          this.#endStory(load, message);
        } else if (load?.end && message.type === 'rest') {
          this.#endLoad(load, load.end);
        } else if (message.type === 'picture') {
          this.#draws.end(this.#findName(frame));
          this.checkSoon();
        } else if (load === undefined && message.type === 'input') {
          this.#lastInputAt = performance.now();
          this.#touch(frame);
        }
      },
      { signal },
    );

    // This event does not reach the window.
    document.addEventListener(
      'load',
      ({ target }) => {
        if (target instanceof HTMLIFrameElement && target.hasAttribute('src')) {
          this.#followFrame(target);
        }
      },
      { capture: true, signal },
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

    // A page stays while it has the focus, and can go after that.
    globalThis.addEventListener('focus', this.checkSoon, { capture: true, signal });

    for (const type of INPUT_EVENTS) {
      globalThis.addEventListener(
        type,
        () => {
          this.#lastInputAt = performance.now();
        },
        { capture: true, passive: true, signal },
      );
    }

    document.addEventListener(
      'visibilitychange',
      () => {
        this.#suspendOrResume();
        this.#watchAbsence();
      },
      { signal },
    );

    signal.addEventListener('abort', () => {
      this.#stopChecks();
      clearTimeout(this.#absenceTimer);
      this.#draws.endAll();

      for (const { page } of this.#running) {
        closeLoadingLayer(page);
      }
    });

    if (this.#canLoad) {
      this.#startLoads(this.#findNeeds());
    }

    this.#suspendOrResume();
    this.#watchAbsence();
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

    this.#endLateLoads();
    this.#draws.check();

    if (isWriting()) {
      this.#stopPresses();
    }

    this.#startLoads(this.#findNeeds());

    if (this.#isMoving) {
      return;
    }

    // Until the mock of a new page runs, the service worker asks another page for its answers. When that page
    // is gone in between, the request of the new page never ends.
    if (this.#busyCount === 0) {
      this.#dropIdlePages();
      this.#startDraw();
    }

    const needs = this.#findNeeds();

    const isDone =
      this.#busyCount === 0 &&
      this.#findNext(needs) === undefined &&
      this.#findDrawable() === undefined;

    // A page that gives its picture leaves its place to the next one in view. The first page tells whether they do.
    const hasLastPages = this.#loaded.size > 0 && !this.#canTakePictures;

    this.#sendUnloadedNames(isDone || hasLastPages ? this.#listUnloadedNames(needs) : []);

    if (isDone) {
      this.#wasFull = false;
      this.#stopChecks();
    }
  }

  // One page at a time, and only while the person does nothing. The pages share one thread, so a movement or a key
  // would wait for the drawing.
  #startDraw(): void {
    const name = this.#findDrawable();
    const hasPaused = performance.now() - Math.max(this.#lastInputAt, this.#movedAt) > PAUSE_MS;

    // An idle page goes before the next one draws.
    if (
      name === undefined ||
      !hasPaused ||
      hasStartedText() ||
      this.#listIdleNames(this.#findNeeds()).length > 0
    ) {
      return;
    }

    const frame = this.#options.findFrame(name);

    // The pointer would rest on the picture next, and load the page again.
    if (frame?.matches(':hover') === true) {
      this.#woken.wake(name);
    }

    this.#drawCounts.set(name, {
      count: this.#countDraws(name) + 1,
      drawKey: this.#options.readDrawKey(name),
    });

    this.#drawableNames.delete(name);
    this.#drawableNames.add(name);
    this.#draws.start(name, frame?.parentElement ?? null);
  }

  #countDraws(name: string): number {
    const draws = this.#drawCounts.get(name);

    return draws?.drawKey === this.#options.readDrawKey(name) ? draws.count : 0;
  }

  #canDraw(name: string): boolean {
    return (
      !this.#options.hasPainter() &&
      this.#drawableNames.has(name) &&
      this.#needsPicture(name) &&
      this.#countDraws(name) < MOST_DRAWS
    );
  }

  // A page that somebody works with no longer shows its story.
  #findDrawable(): string | undefined {
    return isFullView()
      ? undefined
      : [...this.#drawableNames].find(
          (name) => this.#canDraw(name) && !this.#isInUse(name) && !this.#woken.isTouched(name),
        );
  }

  // The page with the focus has the keys of the person.
  #isInUse(name: string): boolean {
    const hasFocus =
      this.#loaded.has(name) && this.#options.findFrame(name) === document.activeElement;

    return hasFocus || this.#options.isInUse(name);
  }

  #needsPicture(name: string): boolean {
    return ['none', 'old'].includes(this.#options.readPicture(name));
  }

  #endLateLoads(): void {
    for (const load of this.#running) {
      if (performance.now() - load.startedAt > LONGEST_LOAD_MS) {
        this.#endLoad(load, load.end ?? LATE_END);

        if (this.#loaded.has(load.state.name)) {
          this.#lateNames.add(load.state.name);
        }
      }
    }
  }

  #watchAbsence(): void {
    clearTimeout(this.#absenceTimer);
    this.#isLongAway = false;

    if (!this.#options.isBoardVisible()) {
      this.#absenceTimer = setTimeout(() => {
        this.#isLongAway = true;
        this.#wasFull = false;
        this.#dropStuckPages();
        this.#dropIdlePages();
      }, LONG_ABSENCE_MS);
    }
  }

  // Behind other windows, a page gets no frames, so it neither ends its load nor draws itself.
  #dropStuckPages(): void {
    const { liveNames } = this.#findNeeds();

    this.#draws.endAll();

    for (const { state } of this.#running) {
      if (!liveNames.has(state.name)) {
        this.#dropPage(state.name);
      }
    }
  }

  #touch(frame: HTMLIFrameElement): void {
    const name = this.#findName(frame);
    const { last, lastTouched } = this.#woken;

    if (name !== undefined && !(last === name && lastTouched === name)) {
      this.#woken.touch(name);
      this.checkSoon();
    }
  }

  #findName(frame: HTMLIFrameElement): string | undefined {
    return this.#states.find(({ name }) => this.#options.findFrame(name) === frame)?.name;
  }

  // The picture stands in the place of the page.
  #dropIdlePages(): void {
    for (const name of this.#listIdleNames(this.#findNeeds())) {
      if (this.#options.readPicture(name) !== 'reading') {
        this.#dropPage(name);
      }
    }
  }

  // The loaded pages that gave their picture, and that nobody uses. After a long absence, also those that would
  // give one later.
  #listIdleNames({ liveNames }: PageNeeds): readonly string[] {
    return [...this.#loaded].filter(
      (name) =>
        !liveNames.has(name) &&
        !this.#draws.has(name) &&
        (!this.#needsPicture(name) || (this.#isLongAway && this.#canDraw(name))),
    );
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

  // The loads that run, with those whose page still draws its picture.
  get #busyCount(): number {
    return this.#running.size + this.#draws.count;
  }

  #isFull({ limit }: PageNeeds): boolean {
    return this.#loaded.size + this.#running.size >= limit;
  }

  get #isMoving(): boolean {
    return performance.now() - this.#movedAt < REST_MS;
  }

  // A person who writes stops to think, so a pause of the keys is no rest.
  get #isPersonBusy(): boolean {
    return hasStartedText() || performance.now() - this.#lastInputAt < INPUT_REST_MS;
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

  // The person waits for the page.
  #isUrgent(state: ScreenState): boolean {
    return this.#hasPriority(state) || this.#woken.names.includes(state.name);
  }

  #findNeeds(): PageNeeds {
    return findPageNeeds(this.#states, {
      ...this.#options,
      hasPage: (state) => this.#hasPage(state),
      isInUse: (name) => this.#isInUse(name),
      isLongAway: this.#isLongAway && !isFullView(),
      woken: this.#woken,
    });
  }

  #startLoads(needs: PageNeeds): void {
    let next = this.#findNext(needs);

    while (next !== undefined && this.#canStart(next, needs)) {
      if (this.#isFull(needs)) {
        this.#dropPage(this.#findLeastNeeded(needs)?.name);
      }

      this.#startLoad(next, needs);
      next = this.#findNext(needs);
    }
  }

  // The page in the full view has the keys of the person, and a story with presses would take them. So such a
  // story then loads only when the person asks for it.
  #isDeferred(state: ScreenState): boolean {
    return state.hasPresses && isFullView() && !this.#hasPriority(state);
  }

  // The needed states load first, then the nearest others while there is room. In each group the states
  // without presses go first, after a state that the person picked or comments on.
  #findNext(needs: PageNeeds): ScreenState | undefined {
    const { limit, liveNames, wanted } = needs;

    const waiting = wanted
      .slice(0, limit)
      .filter(
        ({ state }) =>
          !this.#hasPage(state) &&
          !this.#isDeferred(state) &&
          (liveNames.has(state.name) || this.#needsPicture(state.name)),
      );

    const needed = waiting.filter(({ isNeeded }) => isNeeded);
    const group = needed.length === 0 && !this.#isFull(needs) ? waiting : needed;

    const next =
      group.find(({ state }) => this.#hasPriority(state)) ??
      group.find(({ state }) => this.#isUrgent(state)) ??
      group.find(({ state }) => !state.hasPresses) ??
      group[0];

    return next?.state;
  }

  #listUnloadedNames({ limit, wanted }: PageNeeds): readonly string[] {
    return wanted.slice(limit).flatMap(({ isInView, state }) => {
      const isEmpty = !this.#hasPage(state) && this.#needsPicture(state.name);

      return isInView && isEmpty ? [state.name] : [];
    });
  }

  #sendUnloadedNames(list: readonly string[]): void {
    const names = new Set(list);

    if (names.symmetricDifference(this.#unloadedNames).size > 0) {
      this.#unloadedNames = names;
      this.#options.onUnloadedChange(names);
    }
  }

  #canStart(state: ScreenState, needs: PageNeeds): boolean {
    const { hasPresses, name } = state;
    const running = [...this.#running];

    if (this.#options.findFrame(name) === undefined || !this.#hasRoom(state, needs)) {
      return false;
    }

    const isUrgent = this.#isUrgent(state);

    // The browser frees a page late. So the idle pages go first, and once the board was full, also those that still
    // draw their pictures. Otherwise the new pages would add to their memory.
    const hasLeavingPages =
      this.#listIdleNames(needs).length > 0 ||
      (this.#wasFull && this.#findDrawable() !== undefined);

    if (!isUrgent && (hasLeavingPages || this.#isPersonBusy)) {
      return false;
    }

    if (!hasPresses) {
      const limit = isUrgent ? LOADS_AT_ONCE + 1 : LOADS_AT_ONCE;

      return this.#busyCount < limit && running.every((load) => !load.state.hasPresses);
    }

    // A thread opens before its page loads, and its field has the focus.
    const isFocusFree = !isWriting() || this.#hasPriority(state);

    // The key that asks for the next slide is no typing.
    const hasPaused = isFullView() || performance.now() - this.#lastInputAt > PAUSE_MS;

    return running.length === 0 && isFocusFree && hasPaused;
  }

  // The loaded page that gives its place up first.
  #findLeastNeeded({ limit, ranked, wanted }: PageNeeds): ScreenState | undefined {
    const needed = new Set(wanted.slice(0, limit));

    return ranked.findLast((other) => this.#loaded.has(other.state.name) && !needed.has(other))
      ?.state;
  }

  #hasRoom(state: ScreenState, needs: PageNeeds): boolean {
    const canUnload = !this.#isMoving || this.#isUrgent(state);

    return !this.#isFull(needs) || (canUnload && this.#findLeastNeeded(needs) !== undefined);
  }

  // Ends the load of the page too.
  #dropPage(name: string | undefined): void {
    const load = [...this.#running].find(({ state }) => state.name === name);

    if (load !== undefined) {
      this.#running.delete(load);
      closeLoadingLayer(load.page);
    }

    this.#draws.end(name);

    if (name !== undefined && (this.#loaded.delete(name) || load !== undefined)) {
      this.#drawableNames.delete(name);
      this.#drawCounts.delete(name);
      this.#lateNames.delete(name);
      this.#woken.drop(name);
      this.#options.onUnload(name);
    }
  }

  // The mocked network of the page is gone, and only a new page starts it again. Once is enough: a browser
  // that deletes it again would keep the page loading.
  #loadAgain(frame: HTMLIFrameElement): void {
    const name = this.#findName(frame);

    if (name === undefined || this.#reloadedNames.has(name)) {
      return;
    }

    if (!isFullView() && !this.#options.isInUse(name)) {
      this.#reloadedNames.add(name);
      this.#dropPage(name);
      this.checkSoon();
    }
  }

  // Only an older browser comes here, because the page itself cannot stop its script there. The second load of a frame
  // is no story any more. A page that leaves with no press of the person would do so again.
  #followFrame(frame: HTMLIFrameElement): void {
    const name = this.#findName(frame);

    if (name === undefined || !this.#filledFrames.has(frame)) {
      this.#filledFrames.add(frame);

      return;
    }

    if (this.#loaded.has(name) && this.#woken.isTouched(name)) {
      this.#dropPage(name);
      this.#options.onLeave();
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

    // The page that fills the window gets the focus next.
    if (frame.parentElement === findOpenPage()) {
      return;
    }

    globalThis.addEventListener(
      'blur',
      () => {
        this.#moveFocusSoon(frame, holder);
      },
      { signal: AbortSignal.timeout(LATE_FOCUS_MS) },
    );
  }

  #startLoad(state: ScreenState, needs: PageNeeds): void {
    const frame = this.#options.findFrame(state.name);

    if (frame !== undefined) {
      const page = frame.parentElement;

      this.#running.add({
        end: null,
        frame,
        page,
        startedAt: performance.now(),
        state,
        wasSuspended: false,
      });

      this.#wasFull ||= this.#isFull(needs);
      openLoadingLayer(page);
      this.#filledFrames.delete(frame);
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

  // An app can show an empty page at the end of its story, and draw a moment later. So a picture stays until the
  // page rests, and a press on it then finds its element.
  #endStory(load: RunningLoad, loadEnd: LoadEnd): void {
    const hasPicture = ['old', 'shown'].includes(this.#options.readPicture(load.state.name));

    if (loadEnd.canTakePicture && hasPicture) {
      load.end = loadEnd;
      sendToPage(load.frame, { type: 'wait-for-rest' });
    } else {
      this.#endLoad(load, loadEnd);
    }
  }

  #endLoad(load: RunningLoad, loadEnd: LoadEnd): void {
    const { frame, page, state } = load;
    const { error, pressError } = loadEnd;

    this.#running.delete(load);

    if (this.#pressedName === state.name) {
      this.#pressedName = null;
    } else {
      this.#returnFocus(frame);
    }

    closeLoadingLayer(page);

    if (this.#shouldRetry(load, loadEnd)) {
      this.#options.onUnload(state.name);
      this.checkSoon();

      return;
    }

    if (loadEnd.canTakePicture && error === null && pressError === null) {
      this.#canTakePictures = true;
      this.#drawableNames.add(state.name);
    }

    this.#loaded.add(state.name);
    this.#options.onEnd(state.name, { error, frame, drawTurn: null, pressError });
  }
}

// Loads the pages that a person needs, and the nearest others, until the person leaves the screen. A few load at
// once, and none starts while the person works on the board. While the person rests, one page after the other draws its
// picture, and goes once that stands in its place, except those that a person works with. A story with presses needs
// the one focus of the window. So it loads alone, and it waits while the person types, writes a comment or a text, or
// uses a page in the full view. The timer runs only while a page has to load.
export function loadStates(states: readonly ScreenState[], options: LoadOptions): StateLoads {
  const loader = new StateLoader(states, options);

  loader.start();

  return loader;
}
