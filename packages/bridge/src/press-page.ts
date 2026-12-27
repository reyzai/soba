import type { Point } from './fit-page.ts';

const FOCUSABLE = 'a[href], button, input, select, textarea, [contenteditable], [tabindex]';

const MAIN_BUTTON = 1;

// Presses the element at a point as a mouse does. The browser gives this press no right of a real one, so it
// opens no file window and no list of a native select.
export function pressPage({ x: clientX, y: clientY }: Point): void {
  const element = document.elementFromPoint(clientX, clientY);

  if (element === null) {
    return;
  }

  const press = {
    bubbles: true,
    cancelable: true,
    clientX,
    clientY,
    composed: true,
    detail: 1,
    view: globalThis.window,
  };

  const pointer = { ...press, isPrimary: true, pointerId: 1, pointerType: 'mouse' };

  element.dispatchEvent(new PointerEvent('pointerdown', { ...pointer, buttons: MAIN_BUTTON }));

  const takesFocus = element.dispatchEvent(
    new MouseEvent('mousedown', { ...press, buttons: MAIN_BUTTON }),
  );

  if (takesFocus) {
    element.closest<HTMLElement>(FOCUSABLE)?.focus({ preventScroll: true });
  }

  element.dispatchEvent(new PointerEvent('pointerup', pointer));
  element.dispatchEvent(new MouseEvent('mouseup', press));
  element.dispatchEvent(new MouseEvent('click', press));
}
