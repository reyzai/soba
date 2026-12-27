import type { PageMode } from './messages.ts';

export const CANVAS_ACTIONS = [
  'comment',
  'comments',
  'fit-all',
  'full-height',
  'full-screen',
  'hand',
  'hold-hand',
  'interact',
  'leave',
  'next-state',
  'previous-state',
  'release-hand',
  'search',
  'text',
  'zoom-in',
  'zoom-out',
  'zoom-reset',
] as const;

export type CanvasAction = (typeof CANVAS_ACTIONS)[number];

// The board writes its hints and its list of shortcuts from this map and from the next one.
export const KEY_ACTIONS: ReadonlyMap<string, CanvasAction> = new Map([
  ['+', 'zoom-in'],
  ['-', 'zoom-out'],
  ['=', 'zoom-in'],
  ['arrowleft', 'previous-state'],
  ['arrowright', 'next-state'],
  ['c', 'comment'],
  ['f', 'full-screen'],
  ['h', 'hand'],
  ['t', 'text'],
  ['v', 'interact'],
]);

// By the place of the key: with Shift, a digit gives another sign on each keyboard.
export const SHIFT_ACTIONS: ReadonlyMap<string, CanvasAction> = new Map([
  ['Digit0', 'zoom-reset'],
  ['Digit1', 'fit-all'],
  ['KeyC', 'comments'],
  ['KeyH', 'full-height'],
]);

const SERVER_ACTIONS = new Set<CanvasAction | undefined>(['comment', 'comments', 'text']);

const SLIDE_ACTIONS = new Set<CanvasAction | undefined>(['next-state', 'previous-state']);

// In full screen, the page has every other key.
const FULL_SCREEN_ACTIONS = new Set<CanvasAction | undefined>([
  'comment',
  'full-screen',
  ...SLIDE_ACTIONS,
]);

const TEXT_FIELDS = 'input, select, textarea, [contenteditable]:not([contenteditable=false])';

const APPLE_PLATFORM = /Mac|iPhone|iPad|iPod/u;

export function isApplePlatform(): boolean {
  return APPLE_PLATFORM.test(navigator.userAgent);
}

function isTyping({ view }: KeyboardEvent): boolean {
  return view?.document.activeElement?.matches(TEXT_FIELDS) === true;
}

function hasNoFocus({ view }: KeyboardEvent): boolean {
  return view !== null && view.document.activeElement === view.document.body;
}

function isSearchKey({ ctrlKey, key, metaKey }: KeyboardEvent): boolean {
  return (isApplePlatform() ? metaKey : ctrlKey) && key.toLowerCase() === 'k';
}

const SHARED_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Escape']);

// The keys that a part of the page can use itself: a search, a list of tabs, or an open menu.
export function isSharedKey(event: KeyboardEvent): boolean {
  return isSearchKey(event) || SHARED_KEYS.has(event.key);
}

// The browser scrolls with the arrow keys after the event, so no listener of the page takes them.
function isInSidewaysScroller({ target, view }: KeyboardEvent): boolean {
  let element = target instanceof Element ? target : null;

  while (element !== null && element !== view?.document.body) {
    const { overflowX } = getComputedStyle(element);
    const canScroll = overflowX === 'auto' || overflowX === 'scroll';

    if (canScroll && element.scrollWidth > element.clientWidth) {
      return true;
    }

    element = element.parentElement;
  }

  return false;
}

function findPressAction(event: KeyboardEvent): CanvasAction | undefined {
  const { altKey, code, ctrlKey, key, metaKey, shiftKey } = event;

  if (isTyping(event) || altKey || ctrlKey || metaKey) {
    return undefined;
  }

  // On a button or a link, Space presses it.
  if (code === 'Space' && hasNoFocus(event)) {
    return 'hold-hand';
  }

  const action =
    (shiftKey ? SHIFT_ACTIONS.get(code) : undefined) ?? KEY_ACTIONS.get(key.toLowerCase());

  // Shift with an arrow key selects text.
  const isPageKey = SLIDE_ACTIONS.has(action) && (shiftKey || isInSidewaysScroller(event));

  return isPageKey ? undefined : action;
}

export interface CanvasKeyOptions {
  // Without a server nobody keeps a comment or a new text, and C and T go to the page.
  readonly hasComments: boolean;
  readonly mode: PageMode;
}

function findKeyAction(
  event: KeyboardEvent,
  { hasComments, mode }: CanvasKeyOptions,
): CanvasAction | undefined {
  // The Hand mode has nothing to leave, so Escape goes to a menu or a dialog.
  if (event.key === 'Escape') {
    return mode === 'hand' ? undefined : 'leave';
  }

  if (isSearchKey(event)) {
    return 'search';
  }

  const action = findPressAction(event);

  if (!hasComments && SERVER_ACTIONS.has(action)) {
    return undefined;
  }

  if (mode === 'full-screen') {
    return FULL_SCREEN_ACTIONS.has(action) ? action : undefined;
  }

  return SLIDE_ACTIONS.has(action) ? undefined : action;
}

// Finds what a key does on the canvas, and keeps the key from the page. The board and the page both
// call it, because only the window with the focus hears the key.
export function takeCanvasKey(
  event: KeyboardEvent,
  options: CanvasKeyOptions,
): CanvasAction | undefined {
  if (event.type === 'keyup') {
    return event.code === 'Space' ? 'release-hand' : undefined;
  }

  const action = findKeyAction(event, options);

  if (action === undefined) {
    return undefined;
  }

  event.preventDefault();
  event.stopImmediatePropagation();

  // A held key repeats. Only the zoom goes on.
  return event.repeat && !action.startsWith('zoom') ? undefined : action;
}
