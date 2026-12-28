import { afterEach, expect, it } from 'vitest';

import { openView } from '#scripts/open-view';

const BOARD = 'http://localhost:3000/?board=main';

let untilTestEnd = new AbortController();

// As the board does while a comment is not sent.
function holdDraft(): void {
  globalThis.addEventListener(
    'beforeunload',
    (event) => {
      event.preventDefault();
    },
    { signal: untilTestEnd.signal },
  );
}

afterEach(() => {
  untilTestEnd.abort();
  untilTestEnd = new AbortController();
});

it('shows another view of the same board, also over a comment that nobody sent', () => {
  history.replaceState(null, '', BOARD);
  holdDraft();
  openView(`${BOARD}#screen=Cart`);

  expect(location.href).toBe(`${BOARD}#screen=Cart`);
});

it('leaves no board that has a comment that nobody sent', () => {
  history.replaceState(null, '', BOARD);
  holdDraft();
  openView('http://localhost:3000/?board=cards#screen=Cart');

  expect(location.href).toBe(BOARD);
});
