import { screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';

import { listSentCursors, sendToBoard } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toTeammateMessage } from '#test/render/teammate.ts';

type SentCursor = NonNullable<ReturnType<typeof listSentCursors>[number]>;

// In a window that starts at 0.
const ON_CANVAS = 300;
const BESIDE_CANVAS = -40;

async function movePointer(target: Element, clientX: number): Promise<void> {
  await user.pointer({ coords: { clientX, clientY: 200 }, target });
}

// The last cursor that the others heard, once it differs from the one before.
async function waitForCursor(before: SentCursor | null): Promise<SentCursor> {
  return waitFor(() => {
    const cursor = listSentCursors().at(-1) ?? null;

    if (cursor === null || cursor.x === before?.x) {
      throw new Error('The others heard no new cursor.');
    }

    return cursor;
  });
}

it('keeps the cursor at the edge of the canvas while the pointer is beside it', async () => {
  await openBoard();
  await movePointer(screen.getByRole('main'), ON_CANVAS);

  const onCanvas = await waitForCursor(null);

  await movePointer(screen.getByRole('navigation', { name: 'Screens' }), BESIDE_CANVAS);

  const atEdge = await waitForCursor(onCanvas);

  expect(atEdge.x).toBeLessThan(onCanvas.x);
});

it('tells a person who joins where the pointer rests', async () => {
  await openBoard();
  await movePointer(screen.getByRole('main'), ON_CANVAS);

  const cursor = await waitForCursor(null);
  const count = listSentCursors().length;

  await sendToBoard(toTeammateMessage({}));

  await waitFor(() => {
    expect(listSentCursors().slice(count)).toStrictEqual([cursor]);
  });
});
