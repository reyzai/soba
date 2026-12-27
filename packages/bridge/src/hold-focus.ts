const FOCUS_EVENTS = ['blur', 'focus', 'focusin', 'focusout'];

function stopEvent(event: Event): void {
  event.stopImmediatePropagation();
}

// The next story on the board takes the focus. With its focus events stopped, this one keeps its menu
// open and its form as it is, until the person presses in it.
export function holdFocus(): void {
  const untilPress = new AbortController();

  for (const type of FOCUS_EVENTS) {
    globalThis.addEventListener(type, stopEvent, { capture: true, signal: untilPress.signal });
  }

  for (const type of ['keydown', 'pointerdown']) {
    globalThis.addEventListener(
      type,
      () => {
        untilPress.abort();
      },
      { capture: true, signal: untilPress.signal },
    );
  }
}
