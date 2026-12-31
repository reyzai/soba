import type { PageMessage } from '@soba/bridge';

// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { PictureState, StateLoads, WakeReason } from './load-states.ts';

import { loadStates } from './load-states.ts';

// Happy-dom opens the address of a frame in the document.
const STORY = 'about:blank?id=members--row-menu';
const LONG_THOUGHT_MS = 5000;
const NEXT_CHECK_MS = 100;

// Longer than a story may take to load.
const LONG_COVER_MS = 60_000;

type LoadEnd = Extract<PageMessage, { type: 'load-end' }>;

const LOAD_END: LoadEnd = {
  canTakePicture: false,
  error: null,
  hasMarks: true,
  pressError: null,
  type: 'load-end',
};

const FAILED_PRESS: LoadEnd = { ...LOAD_END, pressError: 'Unable to find the menu' };

const PAGE_LIMIT = 10;
const PAGE_COUNT = 30;
const PAGE_SIZE = 100;

// One row of pages, three times as many as the board holds.
const NAMES = Array.from({ length: PAGE_COUNT }, (_name, index) => `State ${String(index)}`);
const PAGE_LIMIT_WITH_PAINTER = 4;
const FIRST_NAMES = NAMES.slice(0, PAGE_LIMIT);
const MIDDLE_NAMES = NAMES.slice(PAGE_LIMIT, PAGE_LIMIT * 2);
const LAST_NAMES = NAMES.slice(PAGE_LIMIT * 2);

// A page that is loaded keeps its place until another one is clearly nearer.
const CLEARLY_LAST_NAMES = LAST_NAMES.slice(1, -1);
const HALF_PAGE = 0.5;
const ALMOST_ONE_PAGE = 0.9;
const SMALL_MOVEMENT = 0.2;
const WIDTH_OF_ALL = NAMES.length * PAGE_SIZE;

let hasSession = true;
let isBoardVisible = true;
let untilTestEnd = new AbortController();

function openCommentField(): HTMLTextAreaElement {
  const field = document.createElement('textarea');

  document.body.append(field);
  field.focus();

  return field;
}

function openSearchField(): void {
  const field = document.createElement('input');

  document.body.append(field);
  field.focus();
}

// The field of the editor of a text.
function openTextField(): HTMLElement {
  const field = document.createElement('div');

  field.contentEditable = 'true';
  field.tabIndex = 0;
  document.body.append(field);
  field.focus();

  return field;
}

// The page of a card, over the whole board.
function openFullViewPage(): HTMLIFrameElement {
  const card = document.createElement('article');

  card.dataset['cardName'] = 'Full view';
  card.innerHTML = '<div popover="manual"><iframe></iframe></div>';
  document.body.append(card);

  const frame = card.querySelector('iframe');

  if (frame === null) {
    throw new Error('The card has no page.');
  }

  frame.focus();

  return frame;
}

function sendFromPage(frame: HTMLIFrameElement, message: PageMessage): void {
  globalThis.dispatchEvent(Object.assign(new Event('page-message'), { frame, message }));
}

// A browser is still moving the focus during the event, and a page keeps the keys that it gives back there.
// Returns the holder of the focus right after the event.
function takeFocus(frame: HTMLIFrameElement): Element | null {
  frame.focus();
  globalThis.dispatchEvent(new Event('blur'));

  return document.activeElement;
}

interface LoadedStory {
  // What each load that ended told the board.
  readonly errors: readonly (string | null)[];
  readonly frame: HTMLIFrameElement;
  readonly loads: StateLoads;
  readonly pressErrors: readonly (string | null)[];
}

function loadStory(
  hasPresses: boolean,
  priorityNames: readonly string[],
  picture: PictureState = 'none',
): LoadedStory {
  const errors: (string | null)[] = [];
  const pressErrors: (string | null)[] = [];
  const frame = document.createElement('iframe');

  const loads = loadStates([{ hasPresses, id: 'row-menu', name: 'Row menu', url: STORY }], {
    findFrame: () => frame,
    hasPainter: () => false,
    hasSession: () => hasSession,
    isBoardVisible: () => isBoardVisible,
    isInPartnerView: () => false,
    isInUse: () => false,
    isLargerThanPicture: () => false,
    measureCanvas: () => new DOMRect(0, 0, innerWidth, innerHeight),
    onDrawChange: () => undefined,
    onEnd: (_name, { error, pressError }) => {
      errors.push(error);
      pressErrors.push(pressError);
    },
    onLeave: () => undefined,
    onUnloadedChange: () => undefined,
    onUnload: () => {
      frame.removeAttribute('src');
    },
    readDrawKey: () => '',
    readPicture: () => picture,
    readPriorityNames: () => priorityNames,
    signal: untilTestEnd.signal,
  });

  return { errors, frame, loads, pressErrors };
}

function loadStoryWithPresses(priorityNames: readonly string[]): HTMLIFrameElement {
  return loadStory(true, priorityNames).frame;
}

interface CanvasOptions {
  // The Mac app draws the pictures of the pages.
  readonly hasPainter?: boolean;
  readonly namesInPartnerView?: readonly string[];
  readonly namesInUse?: readonly string[];
  // These states have a picture of an earlier version.
  readonly namesWithOldPicture?: readonly string[];
  // These states have a picture from an earlier visit.
  readonly namesWithPicture?: readonly string[];
  // The pages can draw themselves, and only these can not.
  readonly namesWithoutPicture?: readonly string[];
  // This page does not end its load.
  readonly slowName?: string;
  // The width of the window onto the row.
  readonly width?: number;
}

// The pages of `NAMES`, from left to right. Each one answers as soon as it loads.
class Canvas {
  readonly #drawingNames = new Set<string>();
  readonly #frames = new Map<string, HTMLIFrameElement>();
  readonly #canTakePictures: boolean;
  readonly #loads: StateLoads;
  readonly #namesWithoutPicture: readonly string[];
  readonly #picturedNames: Set<string>;
  // The zoom at which a page is larger than its picture.
  public isZoomedIn = false;
  // How many times each page drew itself.
  public readonly drawCounts = new Map<string, number>();
  // What the right pictures show.
  public drawKey = '';
  // The pointer is on this page.
  public pointedName = '';
  public slowName: string;
  // The most pages that the board held at one time.
  public largestCount = 0;
  // The most pages that drew themselves at one time.
  public largestDrawCount = 0;
  #left = 0;
  #priorityName = '';
  #width: number;
  public unloadedNames: readonly string[] = [];

  public constructor(options: CanvasOptions = {}) {
    const { namesInPartnerView = [], namesInUse = [] } = options;
    const { namesWithPicture = [], namesWithoutPicture, width = WIDTH_OF_ALL } = options;
    const { namesWithOldPicture = [] } = options;

    this.#canTakePictures = namesWithoutPicture !== undefined;
    this.#namesWithoutPicture = namesWithoutPicture ?? [];
    this.#picturedNames = new Set(namesWithPicture);
    this.#width = width;
    this.slowName = options.slowName ?? '';

    for (const name of NAMES) {
      this.#mount(name);
    }

    this.#loads = loadStates(
      NAMES.map((name) => ({ hasPresses: false, id: name, name, url: `${STORY}-${name}` })),
      {
        findFrame: (name) => this.#frames.get(name),
        hasPainter: () => options.hasPainter === true,
        hasSession: () => hasSession,
        isBoardVisible: () => isBoardVisible,
        isInPartnerView: (name) => namesInPartnerView.includes(name),
        isInUse: (name) => namesInUse.includes(name),
        isLargerThanPicture: () => this.isZoomedIn,
        measureCanvas: () => new DOMRect(0, 0, this.#width, PAGE_SIZE),
        onDrawChange: (name, drawTurn) => {
          if (drawTurn !== null) {
            this.#drawingNames.add(name);
            this.drawCounts.set(name, (this.drawCounts.get(name) ?? 0) + 1);
            this.largestDrawCount = Math.max(this.largestDrawCount, this.#drawingNames.size);
          }
        },
        onEnd: () => undefined,
        onLeave: () => undefined,
        onUnloadedChange: (names) => {
          this.unloadedNames = [...names];
        },
        onUnload: (name) => {
          this.#mount(name);
        },
        readDrawKey: () => this.drawKey,
        readPicture: (name) => {
          const missing = namesWithOldPicture.includes(name) ? 'old' : 'none';

          return this.#picturedNames.has(name) ? 'shown' : missing;
        },
        readPriorityNames: () => [this.#priorityName],
        signal: untilTestEnd.signal,
      },
    );
  }

  public get loadedNames(): readonly string[] {
    return NAMES.filter((name) => this.#frames.get(name)?.src !== '');
  }

  public deleteWorker(name: string): void {
    const frame = this.#frames.get(name);

    if (frame !== undefined) {
      sendFromPage(frame, { type: 'worker-lost' });
    }
  }

  // The keyboard goes to a page, and nobody pressed in it.
  public focus(name: string): void {
    const page = document.createElement('div');

    page.append(this.#frames.get(name) ?? '');
    document.body.append(page);
    page.querySelector('iframe')?.focus();
  }

  public move(pages: number): void {
    this.#left += pages * PAGE_SIZE;
    this.#loads.followMovement();
  }

  // The person moves the canvas a little, again and again, and the pages answer.
  public moveCanvas(time: number): void {
    for (let passed = 0; passed < time; passed += NEXT_CHECK_MS) {
      this.move(0);
      this.wait(NEXT_CHECK_MS);
    }
  }

  public pick(name: string): void {
    this.#priorityName = name;
    this.#loads.checkSoon();
  }

  // Shows so many pages, from the first one.
  public showFirst(pages: number): void {
    this.#left = 0;
    this.#width = pages * PAGE_SIZE;
    this.#loads.followMovement();
  }

  // The pointer rests on the picture of a page.
  public wake(name: string, reason: WakeReason = 'point'): void {
    this.#loads.wake(name, reason);
  }

  // The person presses something in a page.
  public use(name: string): void {
    const frame = this.#frames.get(name);

    if (frame !== undefined) {
      sendFromPage(frame, { type: 'input' });
    }
  }

  // Lets the time pass, and each page that loads answers.
  public wait(time: number): void {
    for (let passed = 0; passed < time; passed += NEXT_CHECK_MS) {
      vi.advanceTimersByTime(NEXT_CHECK_MS);
      this.largestCount = Math.max(this.largestCount, this.loadedNames.length);

      for (const name of this.loadedNames) {
        this.#answer(name);
      }
    }
  }

  #answer(name: string): void {
    const frame = this.#frames.get(name);

    if (frame === undefined || name === this.slowName) {
      return;
    }

    sendFromPage(frame, { ...LOAD_END, canTakePicture: this.#canTakePictures });

    sendFromPage(frame, { type: 'rest' });

    if (this.#drawingNames.delete(name)) {
      if (!this.#namesWithoutPicture.includes(name)) {
        this.#picturedNames.add(name);
      }

      sendFromPage(frame, { id: name, picture: null, type: 'picture' });
    }
  }

  #mount(name: string): void {
    const x = NAMES.indexOf(name) * PAGE_SIZE;

    this.#frames.set(
      name,
      Object.assign(document.createElement('iframe'), {
        getBoundingClientRect: () => new DOMRect(x - this.#left, 0, PAGE_SIZE, PAGE_SIZE),
        matches: (selector: string) => selector === ':hover' && name === this.pointedName,
      }),
    );
  }
}

// Other windows cover the one of the board, or no longer do.
function setIsCovered(isCovered: boolean): void {
  isBoardVisible = !isCovered;
  document.dispatchEvent(new Event('visibilitychange'));
}

// The session of the person ends, and a new sign-in gives another one.
function startNextSession({ followSession }: StateLoads): void {
  for (const isSignedIn of [false, true]) {
    hasSession = isSignedIn;
    followSession();
    vi.advanceTimersByTime(NEXT_CHECK_MS);
  }
}

beforeEach(() => {
  untilTestEnd = new AbortController();
  vi.useFakeTimers();
});

afterEach(() => {
  untilTestEnd.abort();
  hasSession = true;
  isBoardVisible = true;
  vi.useRealTimers();
  document.body.replaceChildren();
});

describe('A story with presses, while a person writes', () => {
  it.each([
    ['a comment', openCommentField],
    ['a text of a page', openTextField],
  ])('waits until the person leaves the field of %s', (_name, openField) => {
    const field = openField();

    const frame = loadStoryWithPresses([]);

    vi.advanceTimersByTime(LONG_THOUGHT_MS);

    const urlWhileWriting = frame.src;

    field.blur();
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect(urlWhileWriting).toBe('');
    expect(frame.src).toBe(STORY);
  });

  it('ends a load that began before, so its presses take no key', () => {
    const { frame } = loadStory(true, []);
    const urlBefore = frame.src;
    const field = openTextField();

    vi.advanceTimersByTime(NEXT_CHECK_MS);

    const urlWhileWriting = frame.src;

    field.blur();
    vi.advanceTimersByTime(LONG_THOUGHT_MS);

    expect({ urlBefore, urlWhileWriting }).toStrictEqual({ urlBefore: STORY, urlWhileWriting: '' });
    expect(frame.src).toBe(STORY);
  });

  it('loads at once when the comment is about it', () => {
    openCommentField();

    const frame = loadStoryWithPresses(['Row menu']);

    expect(frame.src).toBe(STORY);
  });
});

describe('A story, after the session of the person ended', () => {
  it('waits without an error, and loads again once the session is back', () => {
    const { errors, frame, loads } = loadStory(false, []);

    hasSession = false;
    loads.followSession();
    vi.advanceTimersByTime(LONG_COVER_MS);

    const urlDuringBreak = frame.src;

    frame.src = 'about:blank?sign-in';
    hasSession = true;
    loads.followSession();
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect(errors).toStrictEqual([]);
    expect(urlDuringBreak).toBe(STORY);
    expect(frame.src).toBe(STORY);
  });

  it('starts to load once the session is back', () => {
    hasSession = false;

    const { frame, loads } = loadStory(false, []);

    loads.checkSoon();
    vi.advanceTimersByTime(LONG_COVER_MS);

    const urlDuringBreak = frame.src;

    hasSession = true;
    loads.followSession();
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect(urlDuringBreak).toBe('');
    expect(frame.src).toBe(STORY);
  });

  it('stays when it had loaded before', () => {
    const { errors, frame, loads } = loadStory(false, []);

    sendFromPage(frame, { ...LOAD_END, error: 'It found no button.' });
    frame.src = 'about:blank?used';

    startNextSession(loads);

    expect(errors).toStrictEqual(['It found no button.']);
    expect(frame.src).toBe('about:blank?used');
  });

  it('loads again when it had ended at its time limit, and only once', () => {
    const { errors, frame, loads } = loadStory(false, []);

    vi.advanceTimersByTime(LONG_COVER_MS);
    frame.src = 'about:blank?sign-in';
    startNextSession(loads);

    const urlAfterSignIn = frame.src;

    sendFromPage(frame, LOAD_END);
    frame.src = 'about:blank?used';
    startNextSession(loads);

    expect(errors).toStrictEqual(['It did not load in 20 seconds.', null]);
    expect(urlAfterSignIn).toBe(STORY);
    expect(frame.src).toBe('about:blank?used');
  });
});

describe('A story, while the person is in another page', () => {
  it('waits with its presses while that page fills the window', () => {
    const page = openFullViewPage();
    const { frame, loads } = loadStory(true, []);

    vi.advanceTimersByTime(LONG_THOUGHT_MS);

    const urlInFullView = frame.src;

    page.closest('article')?.remove();
    loads.checkSoon();
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect(urlInFullView).toBe('');
    expect(frame.src).toBe(STORY);
  });

  it('loads at once when it is the next slide', () => {
    const page = openFullViewPage();
    const priorityNames: string[] = [];
    const { frame, loads } = loadStory(true, priorityNames);

    sendFromPage(page, { type: 'input' });
    priorityNames.push('Row menu');
    loads.checkSoon();
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect(frame.src).toBe(STORY);
  });

  it('waits with its presses until the person pauses in a page of the canvas', () => {
    const field = openCommentField();
    const page = document.createElement('iframe');
    const frame = loadStoryWithPresses([]);

    field.blur();
    sendFromPage(page, { type: 'input' });
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    const urlDuringInput = frame.src;

    vi.advanceTimersByTime(LONG_THOUGHT_MS);

    expect(urlDuringInput).toBe('');
    expect(frame.src).toBe(STORY);
  });

  it('gives the focus back to that page once the browser has moved it', () => {
    const page = openFullViewPage();
    const { frame } = loadStory(false, []);

    document.body.append(frame);

    const holderAtEvent = takeFocus(frame);

    vi.advanceTimersByTime(0);

    expect(holderAtEvent).toBe(frame);
    expect(document.activeElement).toBe(page);
  });
});

it('gives the focus back also when a loaded story takes it once more', () => {
  const field = openCommentField();
  const { frame } = loadStory(true, ['Row menu']);

  document.body.append(frame);
  frame.focus();
  sendFromPage(frame, LOAD_END);

  const holderAfterLoad = document.activeElement;
  const holderAtEvent = takeFocus(frame);

  vi.advanceTimersByTime(0);

  expect(holderAfterLoad).toBe(field);
  expect(holderAtEvent).toBe(frame);
  expect(document.activeElement).toBe(field);
});

describe('A story, while other windows cover the board', () => {
  it('keeps the time that it has to load', () => {
    const { errors, frame } = loadStory(false, []);

    setIsCovered(true);
    vi.advanceTimersByTime(LONG_COVER_MS);
    setIsCovered(false);
    vi.advanceTimersByTime(NEXT_CHECK_MS);
    sendFromPage(frame, LOAD_END);

    expect(errors).toStrictEqual([null]);
  });

  it('loads again when it failed there, once the window shows', () => {
    const { errors, frame } = loadStory(true, []);

    setIsCovered(true);
    sendFromPage(frame, { ...LOAD_END, error: 'Unable to find the menu' });
    vi.advanceTimersByTime(LONG_COVER_MS);

    const urlWhileCovered = frame.src;

    setIsCovered(false);
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect(urlWhileCovered).toBe('');
    expect(errors).toStrictEqual([]);
    expect(frame.src).toBe(STORY);

    sendFromPage(frame, { ...LOAD_END, error: 'Unable to find the menu' });

    expect(errors).toStrictEqual(['Unable to find the menu']);
  });

  it('starts to load once the window shows', () => {
    setIsCovered(true);

    const { frame } = loadStory(false, []);

    vi.advanceTimersByTime(LONG_COVER_MS);

    const urlWhileCovered = frame.src;

    setIsCovered(false);
    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect(urlWhileCovered).toBe('');
    expect(frame.src).toBe(STORY);
  });
});

describe('A story whose press fails', () => {
  it('loads once more, and tells the board nothing when the press then works', () => {
    const { frame, pressErrors } = loadStory(true, []);

    sendFromPage(frame, FAILED_PRESS);

    const urlAfterFailure = frame.src;

    vi.advanceTimersByTime(NEXT_CHECK_MS);

    expect({ pressErrors, urlAfterFailure }).toStrictEqual({
      pressErrors: [],
      urlAfterFailure: '',
    });

    expect(frame.src).toBe(STORY);

    sendFromPage(frame, LOAD_END);

    expect(pressErrors).toStrictEqual([null]);
  });

  // No mark of a text can be in the way of such a press.
  it('tells the board at once when the page marks no text', () => {
    const { frame, pressErrors } = loadStory(true, []);

    sendFromPage(frame, { ...FAILED_PRESS, hasMarks: false });

    expect(pressErrors).toStrictEqual(['Unable to find the menu']);
  });

  it('tells the board when the press fails again', () => {
    const { frame, pressErrors } = loadStory(true, []);

    sendFromPage(frame, FAILED_PRESS);
    vi.advanceTimersByTime(NEXT_CHECK_MS);
    sendFromPage(frame, FAILED_PRESS);

    expect(pressErrors).toStrictEqual(['Unable to find the menu']);
  });
});

describe('A page that lost the worker of its story', () => {
  it('loads once more, and stays as it is the next time', () => {
    const { frame } = loadStory(false, []);

    vi.advanceTimersByTime(NEXT_CHECK_MS);
    sendFromPage(frame, LOAD_END);

    sendFromPage(frame, { type: 'worker-lost' });

    const urlAfterLoss = frame.src;

    vi.advanceTimersByTime(NEXT_CHECK_MS);

    const urlAfterCheck = frame.src;

    sendFromPage(frame, LOAD_END);
    sendFromPage(frame, { type: 'worker-lost' });

    expect({ urlAfterCheck, urlAfterLoss, urlAfterSecondLoss: frame.src }).toStrictEqual({
      urlAfterCheck: STORY,
      urlAfterLoss: '',
      urlAfterSecondLoss: STORY,
    });
  });

  it('stays as it is while somebody writes a comment on it', () => {
    const [name = ''] = NAMES;
    const canvas = new Canvas({ namesInUse: [name] });

    canvas.wait(LONG_THOUGHT_MS);
    canvas.deleteWorker(name);

    expect(canvas.loadedNames).toContain(name);
  });

  it('stays as it is while it fills the window', () => {
    const { frame } = loadStory(false, []);

    vi.advanceTimersByTime(NEXT_CHECK_MS);
    sendFromPage(frame, LOAD_END);
    openFullViewPage().replaceWith(frame);

    sendFromPage(frame, { type: 'worker-lost' });

    expect(frame.src).toBe(STORY);
  });
});

describe('A canvas with more pages in view than the board holds', () => {
  it('loads the pages nearest to the middle, and names the empty ones', () => {
    const canvas = new Canvas();

    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(MIDDLE_NAMES);
    expect(new Set(canvas.unloadedNames)).toStrictEqual(new Set([...FIRST_NAMES, ...LAST_NAMES]));
  });

  it('keeps the same pages after small movements', () => {
    const canvas = new Canvas();

    canvas.wait(LONG_THOUGHT_MS);

    canvas.move(HALF_PAGE);
    canvas.wait(LONG_THOUGHT_MS);
    canvas.move(-HALF_PAGE * 2);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(MIDDLE_NAMES);
  });

  it('gives the pages of the new middle a place once the canvas rests', () => {
    const canvas = new Canvas();

    canvas.wait(LONG_THOUGHT_MS);

    for (let step = 0; step < PAGE_LIMIT * 2; step += 1) {
      canvas.move(HALF_PAGE);
      canvas.wait(NEXT_CHECK_MS);
    }

    const namesInMovement = canvas.loadedNames;

    canvas.wait(LONG_THOUGHT_MS);

    expect(namesInMovement).toStrictEqual(MIDDLE_NAMES);
    expect(canvas.loadedNames).toHaveLength(PAGE_LIMIT);
    expect(canvas.loadedNames).toStrictEqual(expect.arrayContaining(CLEARLY_LAST_NAMES));
  });

  it('loads the empty pages when the person zooms in on them', () => {
    const canvas = new Canvas();

    canvas.wait(LONG_THOUGHT_MS);
    canvas.showFirst(PAGE_LIMIT);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
    expect(canvas.unloadedNames).toStrictEqual([]);
  });

  it('names the pages that come into view after the board is full', () => {
    const canvas = new Canvas({ width: PAGE_LIMIT * PAGE_SIZE });

    canvas.wait(LONG_THOUGHT_MS);
    canvas.showFirst(PAGE_LIMIT + 1);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.unloadedNames).toStrictEqual(MIDDLE_NAMES.slice(0, 1));
  });
});

describe('A full board', () => {
  const [first = ''] = NAMES;

  it('keeps a page that a small movement takes over the edge', () => {
    const canvas = new Canvas({ width: (PAGE_LIMIT - 1) * PAGE_SIZE });

    canvas.move(ALMOST_ONE_PAGE);
    canvas.wait(LONG_THOUGHT_MS);
    canvas.move(SMALL_MOVEMENT);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
  });

  it('loads the pages in view first, then the nearest others', () => {
    const canvas = new Canvas({ width: PAGE_SIZE * 2 });

    canvas.wait(NEXT_CHECK_MS);

    expect(canvas.loadedNames).toStrictEqual(expect.arrayContaining(NAMES.slice(0, 2)));

    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
    expect(canvas.unloadedNames).toStrictEqual([]);
  });

  it('loads a picked page at once, also while the canvas moves', () => {
    const canvas = new Canvas();

    canvas.wait(LONG_THOUGHT_MS);
    canvas.move(HALF_PAGE);
    canvas.pick(first);
    canvas.wait(NEXT_CHECK_MS);

    expect(canvas.loadedNames).toContain(first);
    expect(canvas.loadedNames).toHaveLength(PAGE_LIMIT);
  });

  it('keeps a page that somebody uses, at the edge and out of view', () => {
    const canvas = new Canvas({ namesInUse: [first] });

    canvas.wait(LONG_THOUGHT_MS);

    const namesWithAllInView = canvas.loadedNames;

    canvas.move(PAGE_LIMIT);
    canvas.wait(LONG_THOUGHT_MS);

    expect(namesWithAllInView).toContain(first);
    expect(canvas.loadedNames).toContain(first);
    expect(canvas.loadedNames).toHaveLength(PAGE_LIMIT);
  });

  it('keeps the page that the person used last, with what they typed in it', () => {
    const canvas = new Canvas({ width: PAGE_SIZE * PAGE_LIMIT });

    canvas.wait(LONG_THOUGHT_MS);
    canvas.use(first);
    canvas.move(PAGE_LIMIT);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toContain(first);
    expect(canvas.loadedNames).toHaveLength(PAGE_LIMIT);
  });

  it('holds no more pages when a partner sees all of them', () => {
    const canvas = new Canvas({ namesInPartnerView: NAMES, width: PAGE_SIZE * 2 });

    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
    expect(canvas.unloadedNames).toStrictEqual([]);
  });
});

const LIVE_LIMIT = 3;
const LOADS_AT_ONCE = 2;
const DRAWS_FOR_ONE_PICTURE = 2;
const [FIRST = '', SECOND = '', THIRD = '', FOURTH = '', FIFTH = ''] = NAMES;

describe('A canvas whose pages give a picture', () => {
  it('shows the pages first, and then each one gives its picture and goes', () => {
    const canvas = new Canvas({ namesWithoutPicture: [], width: PAGE_LIMIT * PAGE_SIZE });

    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([]);
    expect(canvas.largestCount).toBe(PAGE_LIMIT);
    expect(canvas.largestDrawCount).toBe(1);
  });

  it('gives a picture to more states than it holds pages', () => {
    const canvas = new Canvas({ namesWithoutPicture: [] });

    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([]);
    expect(canvas.unloadedNames).toStrictEqual([]);
  });

  it('holds few pages beside a painter, and none of them draws itself', () => {
    const canvas = new Canvas({ hasPainter: true, namesWithoutPicture: [] });

    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toHaveLength(PAGE_LIMIT_WITH_PAINTER);
    expect(canvas.unloadedNames).toHaveLength(NAMES.length - PAGE_LIMIT_WITH_PAINTER);
    expect(canvas.drawCounts.size).toBe(0);
  });

  // The browser frees a page late, so ten live pages with others that come and go would fill the memory.
  it('loads only a few more at a time, once it held as many pages as it can', () => {
    const canvas = new Canvas({ namesWithoutPicture: [] });

    canvas.moveCanvas(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toHaveLength(PAGE_LIMIT);

    const counts: number[] = [];

    for (let passed = 0; passed < LONG_COVER_MS; passed += NEXT_CHECK_MS) {
      canvas.wait(NEXT_CHECK_MS);
      counts.push(canvas.loadedNames.length);
    }

    const laterCounts = counts.slice(counts.findIndex((count) => count <= LOADS_AT_ONCE));

    expect(canvas.loadedNames).toStrictEqual([]);
    expect(Math.max(...laterCounts)).toBe(LOADS_AT_ONCE);
  });
});

describe('A page that can give its picture', () => {
  // Its picture would take the pointer, and load it again.
  it('keeps the page under the pointer, also after its picture', () => {
    const canvas = new Canvas({ namesWithoutPicture: [], width: PAGE_SIZE * 2 });

    canvas.pointedName = SECOND;
    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([SECOND]);
  });

  it('asks no page to draw itself while the person moves the canvas', () => {
    const canvas = new Canvas({ namesWithoutPicture: [], width: PAGE_SIZE * 2 });

    canvas.moveCanvas(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
    expect(canvas.largestDrawCount).toBe(0);

    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([]);
  });

  // The mock of one page can still answer for another one that starts.
  it('keeps every page while another one loads', () => {
    const canvas = new Canvas({
      namesWithoutPicture: [],
      slowName: SECOND,
      width: PAGE_SIZE * 2,
    });

    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);

    canvas.slowName = '';
    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([]);
  });

  it('gives a state with a picture of an earlier version a new one', () => {
    const canvas = new Canvas({
      namesWithOldPicture: [FIRST],
      namesWithoutPicture: [],
      width: PAGE_SIZE,
    });

    canvas.moveCanvas(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toContain(FIRST);

    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([]);
  });

  it('starts no page that has a picture from before', () => {
    const canvas = new Canvas({ namesWithPicture: NAMES, namesWithoutPicture: [] });

    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.largestCount).toBe(0);
  });

  it('keeps a page that no picture shows as it is, and asks it twice for each right picture', () => {
    const canvas = new Canvas({ namesWithoutPicture: [SECOND] });

    canvas.wait(LONG_COVER_MS);

    const firstCount = canvas.drawCounts.get(SECOND);

    canvas.drawKey = 'A new text';
    canvas.move(0);
    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([SECOND]);
    expect(firstCount).toBe(DRAWS_FOR_ONE_PICTURE);
    expect(canvas.drawCounts.get(SECOND)).toBe(DRAWS_FOR_ONE_PICTURE * 2);
  });

  it('keeps the page with the focus, and goes once another element has it', () => {
    const canvas = new Canvas({ namesWithoutPicture: [], width: PAGE_SIZE });

    canvas.moveCanvas(LONG_THOUGHT_MS);
    canvas.focus(FIRST);
    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([FIRST]);

    openSearchField();
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual([]);
  });
});

// The pages share the thread of the board, so a load would stop what the person does.
describe('A canvas that loads, while a person works on the board', () => {
  it.each(['keydown', 'pointerdown', 'pointermove', 'wheel'])(
    'starts no other page during each %s, and goes on after a short rest',
    (type) => {
      const canvas = new Canvas({ width: PAGE_LIMIT * PAGE_SIZE });
      const firstNames = canvas.loadedNames;

      for (let passed = 0; passed < LONG_THOUGHT_MS; passed += NEXT_CHECK_MS) {
        document.body.dispatchEvent(new Event(type, { bubbles: true }));
        canvas.wait(NEXT_CHECK_MS);
      }

      expect(canvas.loadedNames).toStrictEqual(firstNames);

      canvas.wait(LONG_THOUGHT_MS);

      expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
    },
  );

  it('starts no other page until the person leaves the field of a comment', () => {
    const canvas = new Canvas({ width: PAGE_LIMIT * PAGE_SIZE });
    const firstNames = canvas.loadedNames;
    const field = openCommentField();

    field.value = 'Wrong colour';

    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual(firstNames);

    field.blur();
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
  });

  it('draws nothing while the person writes a comment, and goes on after that', () => {
    const canvas = new Canvas({ namesWithoutPicture: [], width: PAGE_SIZE });

    canvas.moveCanvas(LONG_THOUGHT_MS);

    const field = openCommentField();

    field.value = 'Wrong colour';

    canvas.wait(LONG_COVER_MS);

    expect(canvas.largestDrawCount).toBe(0);

    field.blur();
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.largestDrawCount).toBe(1);
    expect(canvas.loadedNames).toStrictEqual([]);
  });

  // The field of a thread takes the focus also for a person who only reads.
  it('goes on beside an open field without a text', () => {
    const canvas = new Canvas({ width: PAGE_LIMIT * PAGE_SIZE });

    openCommentField();
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
  });

  it('loads a page that the person picks at once', () => {
    const canvas = new Canvas({ width: PAGE_LIMIT * PAGE_SIZE });
    const picked = FIRST_NAMES.find((name) => !canvas.loadedNames.includes(name)) ?? '';

    openCommentField().value = 'Wrong colour';
    canvas.pick(picked);
    canvas.wait(NEXT_CHECK_MS);

    expect(canvas.loadedNames).toContain(picked);
  });
});

it.each(['old', 'shown'] as const)('keeps a picture that is %s until the page rests', (picture) => {
  const { errors, frame, loads } = loadStory(false, [], picture);

  loads.wake('Row menu', 'point');
  vi.advanceTimersByTime(NEXT_CHECK_MS);
  sendFromPage(frame, { ...LOAD_END, canTakePicture: true });

  expect(errors).toStrictEqual([]);

  sendFromPage(frame, { type: 'rest' });

  expect(errors).toStrictEqual([null]);
});

describe('A page beside its picture', () => {
  it('loads once the person points at it, and stays', () => {
    const canvas = new Canvas({ namesWithPicture: NAMES, namesWithoutPicture: [] });

    canvas.wake(THIRD);
    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([THIRD]);
  });

  it.each([
    [
      'changed',
      (canvas: Canvas): void => {
        canvas.wake(FIRST);
        canvas.wait(LONG_THOUGHT_MS);
        canvas.use(FIRST);
      },
    ],
    [
      'woke with a press on its picture',
      (canvas: Canvas): void => {
        canvas.wake(FIRST, 'press');
        canvas.wait(LONG_THOUGHT_MS);
      },
    ],
  ])('keeps a page that the person %s before those that they pointed at', (_name, usePage) => {
    const canvas = new Canvas({ namesWithPicture: NAMES, namesWithoutPicture: [] });

    usePage(canvas);

    for (const name of [SECOND, THIRD, FOURTH]) {
      canvas.wake(name);
      canvas.wait(LONG_THOUGHT_MS);
    }

    expect(canvas.loadedNames).toStrictEqual([FIRST, THIRD, FOURTH]);
  });

  it.each(['point', 'press'] as const)(
    'comes for a %s also after three used pages, and the one used longest ago goes',
    (reason) => {
      const canvas = new Canvas({ namesWithPicture: NAMES, namesWithoutPicture: [] });

      for (const name of [FIRST, SECOND, THIRD]) {
        canvas.wake(name, 'press');
        canvas.wait(LONG_THOUGHT_MS);
        canvas.use(name);
      }

      canvas.wake(FOURTH, reason);
      canvas.wait(LONG_THOUGHT_MS);

      expect(canvas.loadedNames).toStrictEqual([SECOND, THIRD, FOURTH]);
    },
  );

  it('keeps the page that the person used last and the one that they woke last, beside each page in use', () => {
    const canvas = new Canvas({
      namesInUse: [SECOND, THIRD, FOURTH],
      namesWithPicture: NAMES,
      namesWithoutPicture: [],
    });

    canvas.wake(FIRST);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual([FIRST, SECOND, THIRD, FOURTH]);

    canvas.use(FIRST);
    canvas.wake(FIFTH);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual([FIRST, SECOND, THIRD, FOURTH, FIFTH]);
  });
});

describe('The pages beside their pictures', () => {
  it('show themselves near the middle, once the zoom needs more than a picture', () => {
    const canvas = new Canvas({
      namesWithPicture: NAMES,
      namesWithoutPicture: [],
      width: PAGE_SIZE * (LIVE_LIMIT + 2),
    });

    canvas.isZoomedIn = true;
    canvas.move(0);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual([SECOND, THIRD, FOURTH]);

    canvas.isZoomedIn = false;
    canvas.move(0);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual([]);
  });

  it('go when nobody changed them, once other windows cover the board for a minute', () => {
    const canvas = new Canvas({ namesWithPicture: NAMES, namesWithoutPicture: [] });

    canvas.pick(FIRST);
    canvas.wake(SECOND);
    canvas.wake(THIRD);
    canvas.wait(LONG_THOUGHT_MS);
    canvas.use(THIRD);
    setIsCovered(true);
    canvas.wait(LONG_THOUGHT_MS);

    const namesAtFirst = canvas.loadedNames;

    canvas.wait(LONG_COVER_MS);

    expect(namesAtFirst).toStrictEqual([FIRST, SECOND, THIRD]);
    expect(canvas.loadedNames).toStrictEqual([THIRD]);

    setIsCovered(false);
    canvas.wait(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual([FIRST, THIRD]);
  });

  it('go also without their pictures, once other windows cover the board for a minute', () => {
    const canvas = new Canvas({ namesWithoutPicture: [], width: PAGE_SIZE * 2 });

    canvas.moveCanvas(LONG_THOUGHT_MS);
    canvas.use(FIRST);
    setIsCovered(true);
    canvas.wait(LONG_COVER_MS);

    expect(canvas.loadedNames).toStrictEqual([FIRST]);

    setIsCovered(false);
    canvas.moveCanvas(LONG_THOUGHT_MS);

    expect(canvas.loadedNames).toStrictEqual(FIRST_NAMES);
  });
});
