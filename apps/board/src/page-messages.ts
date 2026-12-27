import type { BoardMessage, CanvasKeyOptions, PageMessage } from '@soba/bridge';

import { PAGE_MESSAGE, PAGE_OPENED } from '@soba/bridge';

import { PAGES_ORIGIN } from './screens.ts';

const PAGE_MESSAGE_EVENT = 'page-message';

// A message of a page, as an event on its frame.
export class PageMessageEvent extends Event {
  public readonly frame: HTMLIFrameElement;
  public readonly message: PageMessage;

  public constructor(frame: HTMLIFrameElement, message: PageMessage) {
    super(PAGE_MESSAGE_EVENT, { bubbles: true });

    this.frame = frame;
    this.message = message;
  }
}

declare global {
  interface HTMLElementEventMap {
    [PAGE_MESSAGE_EVENT]: PageMessageEvent;
  }

  interface WindowEventMap {
    [PAGE_MESSAGE_EVENT]: PageMessageEvent;
  }
}

const ports = new WeakMap<HTMLIFrameElement, MessagePort>();

// The board cannot see what a person does in a page, so a story can make it up. But a person presses keys
// only in the page with the focus, and points only at the page under the pointer.
function canBeFromPerson(frame: HTMLIFrameElement, message: PageMessage): boolean {
  const hasFocus = document.activeElement === frame;
  const hasPointer = frame.matches(':hover');

  if (message.type === 'action') {
    return hasFocus;
  }

  if (message.type === 'input') {
    return hasFocus || hasPointer;
  }

  return hasPointer || !(message.type === 'zoom' || (message.type === 'pointer' && message.at));
}

function findSourceFrame(source: MessageEventSource | null): HTMLIFrameElement | undefined {
  return [...document.querySelectorAll('iframe')].find(
    ({ contentWindow }) => contentWindow === source,
  );
}

// WebKit keeps an open port with a listener until the board closes it, and the port keeps the frame. So
// `closePage` ends it, and the listener holds the frame alone, without the window of the page.
function openPort(frame: HTMLIFrameElement, port: MessagePort): void {
  port.addEventListener('message', (event) => {
    const { data: message } = PAGE_MESSAGE.safeParse(event.data);

    if (message !== undefined && canBeFromPerson(frame, message)) {
      frame.dispatchEvent(new PageMessageEvent(frame, message));
    }
  });

  port.start();
  ports.set(frame, port);
}

function connectPage({ data, origin, ports: [port], source }: MessageEvent): void {
  if (data !== PAGE_OPENED || origin !== PAGES_ORIGIN || port === undefined) {
    return;
  }

  const frame = findSourceFrame(source);

  if (frame !== undefined) {
    openPort(frame, port);
  }
}

// Opens a channel to each page as soon as it runs. The pages have an origin of their own, so messages
// are the only way in and out. A page is not trusted: a message that breaks the schema goes nowhere.
export function connectPages(): void {
  globalThis.addEventListener('message', connectPage);
}

// Ends the channel of a page that the board removed.
export function closePage(frame: HTMLIFrameElement): void {
  ports.get(frame)?.close();
  ports.delete(frame);
}

// A page that is still on its way gets no message.
export function sendToPage(frame: HTMLIFrameElement, message: BoardMessage): void {
  ports.get(frame)?.postMessage(message);
}

// Tells the page how the board shows it. A page that is still on its way hears it after its load.
export function sendMode(frame: HTMLIFrameElement, { hasComments, mode }: CanvasKeyOptions): void {
  sendToPage(frame, {
    hasComments,
    mode: frame.closest('[popover]') === null ? mode : 'full-screen',
    type: 'mode',
  });
}
