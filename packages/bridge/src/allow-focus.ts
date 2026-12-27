const JUMP_ID = 'focus-jump';

interface FocusTarget {
  focus: (this: HTMLElement, options?: FocusOptions) => void;
}

function canHaveFocus(element: HTMLElement): boolean {
  const hasTabIndex = element.tabIndex >= 0 || element.hasAttribute('tabindex');

  return element.isConnected && hasTabIndex && !element.matches(':disabled');
}

// Jumps to the element as a link does. The jump also puts it at the top of its page, and `focus()` only
// brings it into view.
function moveFocus(element: HTMLElement, options?: FocusOptions): void {
  const places = [];

  for (let scroller = element.parentElement; scroller !== null; scroller = scroller.parentElement) {
    places.push({ left: scroller.scrollLeft, scroller, top: scroller.scrollTop });
  }

  const hasId = element.id !== '';

  if (!hasId) {
    element.id = JUMP_ID;
  }

  location.replace(`#${encodeURIComponent(element.id)}`);

  if (!hasId) {
    element.removeAttribute('id');
  }

  for (const { left, scroller, top } of places) {
    scroller.scrollTo({ behavior: 'instant', left, top });
  }

  if (options?.preventScroll !== true) {
    element.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
}

// Safari ignores `focus()` in a frame of another site until the person presses there, so a story that types
// would type into nothing. A jump to the element gives it the focus there too, and the board keeps its own.
export function allowFocus(): void {
  const elements: FocusTarget = HTMLElement.prototype;
  const { focus: focusElement } = elements;

  elements.focus = function focus(options): void {
    const untilEnd = new AbortController();
    const focusEvents: FocusEvent[] = [];

    // An element can give its focus to another one at once.
    this.addEventListener(
      'focus',
      (event) => {
        focusEvents.push(event);
      },
      { signal: untilEnd.signal },
    );

    focusElement.call(this, options);
    untilEnd.abort();

    if (focusEvents.length === 0 && document.activeElement !== this && canHaveFocus(this)) {
      moveFocus(this, options);
    }
  };
}
