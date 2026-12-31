import type { PageMessage, PagePoint } from './messages.ts';
import type { PageMirror } from './page-mirror.ts';

import { onPersonInput } from './person-input.ts';
import { Throttle } from './throttle.ts';
import { watchLinks } from './watch-links.ts';

// The other boards draw a smooth way from these points.
export const POINTER_INTERVAL_MS = 40;

interface PersonInput {
  readonly mirror: PageMirror;
  readonly onInput: () => void;
  readonly sendMessage: (message: PageMessage) => void;
}

// Tells the board where the person points in the page, and when they press, type or scroll in it. It also
// tells which other page a link names.
export function sendPersonInput({ mirror, onInput, sendMessage }: PersonInput): void {
  onPersonInput(() => {
    onInput();
    sendMessage({ type: 'input' });
  });

  watchLinks((path) => {
    sendMessage({ path, type: 'link' });
  });

  const points = new Throttle(POINTER_INTERVAL_MS, (at: PagePoint) => {
    sendMessage({ at, type: 'pointer' });
  });

  globalThis.addEventListener(
    'pointermove',
    ({ clientX: x, clientY: y }) => {
      points.send(mirror.readPoint({ x, y }));
    },
    { capture: true, passive: true },
  );

  document.documentElement.addEventListener('pointerleave', () => {
    points.cancel();
    sendMessage({ at: null, type: 'pointer' });
  });
}
