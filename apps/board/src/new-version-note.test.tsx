import { screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { sendUnknownMessage } from '#test/render/board-server.ts';
import { openThread, user } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

const NOTE = 'Soba has a new version. Reload to go on.';
const WARNING = 'You lose the text that you did not send.';

it('says that Soba has a new version when the server says what the board cannot read', async () => {
  const reload = vi.spyOn(location, 'reload');

  await openBoard();
  await sendUnknownMessage();

  expect(screen.getByText(NOTE)).toBeTruthy();
  expect(screen.queryByText(WARNING)).toBeNull();
  expect(reload).not.toHaveBeenCalled();

  await user.click(screen.getByRole('button', { name: 'Reload' }));

  expect(reload).toHaveBeenCalledOnce();
});

it('warns about a comment that the person did not send', async () => {
  await openBoard([toThread({ id: 91 })]);
  await user.type(await openThread('Wrong colour'), 'Not sent yet');
  await sendUnknownMessage();

  expect(screen.getByText(NOTE)).toBeTruthy();
  expect(screen.getByText(WARNING)).toBeTruthy();
});
