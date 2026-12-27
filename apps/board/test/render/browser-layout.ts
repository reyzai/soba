const WINDOW = { height: 768, width: 1024 };

// Happy-dom lays nothing out. React Flow draws no node before it knows the size of the canvas, and a
// press on a page needs the size of that page. So every element has the size of the window.
export function installLayout(): void {
  for (const name of ['clientHeight', 'offsetHeight']) {
    Object.defineProperty(HTMLElement.prototype, name, { value: WINDOW.height });
  }

  for (const name of ['clientWidth', 'offsetWidth']) {
    Object.defineProperty(HTMLElement.prototype, name, { value: WINDOW.width });
  }

  Object.defineProperty(Element.prototype, 'getBoundingClientRect', {
    value: () => new DOMRect(0, 0, WINDOW.width, WINDOW.height),
  });
}

// Happy-dom has no popover API. The board only calls these two and reads its own attribute, and nothing
// stands above or below another element here.
export function installPopover(): void {
  for (const name of ['hidePopover', 'showPopover']) {
    Object.defineProperty(HTMLElement.prototype, name, { value: () => undefined });
  }
}

function addWindow(event: MouseEvent): void {
  if (event.view !== null) {
    return;
  }

  const { button, clientX, clientY, detail, target, type } = event;

  const press = new MouseEvent(type, {
    bubbles: true,
    button,
    cancelable: true,
    clientX,
    clientY,
    detail,
    view: globalThis.window,
  });

  event.stopImmediatePropagation();

  if (target?.dispatchEvent(press) === false) {
    event.preventDefault();
  }
}

// A press of `user-event` names no window, and d3 reads the document of its window. So the page gets
// the same press with its window.
export function installPressWindow(): void {
  globalThis.addEventListener('mousedown', addWindow, { capture: true });
  globalThis.addEventListener('mouseup', addWindow, { capture: true });
}
