import { screen, waitFor } from '@testing-library/react';
import { expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

it.each([
  { count: 0, name: 'Comments', text: '' },
  { count: 1, name: 'Comments, 1 open', text: '1' },
  { count: 12, name: 'Comments, 12 open', text: '9+' },
])('says that $count comments are open', async ({ count, name, text }) => {
  await openBoard([
    ...Array.from({ length: count }, (_none, index) => toThread({ id: index + 1 })),
    { ...toThread({ id: 100 }), status: 'resolved' },
  ]);

  const toggle = await screen.findByRole('button', { name });

  expect(toggle.textContent).toBe(text);
});

it('opens and closes the list with Shift and C', async () => {
  await openBoard([]);
  await user.keyboard('{Shift>}C{/Shift}');

  expect(await screen.findByRole('complementary', { name: 'Comments' })).toBeTruthy();

  await user.keyboard('{Shift>}C{/Shift}');

  await waitFor(() => {
    expect(screen.queryByRole('complementary', { name: 'Comments' })).toBeNull();
  });
});
