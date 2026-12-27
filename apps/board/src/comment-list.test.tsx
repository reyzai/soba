import { screen, within } from '@testing-library/react';
import { expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';

it('shows only the comments with the picked status', async () => {
  await openBoard([
    toThread({ comments: [toComment({ id: 1, text: 'Too dark' })], id: 1 }),
    { ...toThread({ id: 2 }), status: 'resolved' },
  ]);

  await user.click(screen.getByRole('button', { name: /^Comments/u }));

  const list = within(await screen.findByRole('complementary', { name: 'Comments' }));

  expect(list.getByRole('button', { name: /Too dark/u })).toBeTruthy();
  expect(list.getByRole('button', { name: /Wrong colour/u })).toBeTruthy();

  await user.click(list.getByRole('combobox', { name: 'Show' }));
  await user.click(await screen.findByRole('option', { name: 'Resolved' }));

  expect(await list.findByRole('button', { name: /Wrong colour/u })).toBeTruthy();
  expect(list.queryByRole('button', { name: /Too dark/u })).toBeNull();
});
