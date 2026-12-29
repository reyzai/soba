import { act, screen } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { expect, it } from 'vitest';

import { server } from '#test/render/board-server.ts';
import { openThread, user } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

const PEOPLE_PATH = '/api/boards/:board/people';
const PEOPLE = { people: [{ id: 'person-mira', name: 'Mira Lind' }] };
const FAILURE = /^The list of the people did not load/u;

// No board of this file has a list before, because a page keeps the last one.
it('says that the people did not load, and tries again with the next "@"', async () => {
  server.use(http.get(PEOPLE_PATH, () => HttpResponse.error()));
  await openBoard([toThread({ id: 61 })]);
  await user.type(await openThread('Wrong colour'), '@');

  expect(await screen.findByText(FAILURE)).toBeTruthy();

  const { promise, resolve } = Promise.withResolvers<null>();

  server.use(
    http.get(PEOPLE_PATH, async () => {
      await promise;

      return HttpResponse.json(PEOPLE);
    }),
  );

  await user.keyboard('{Control>}a{/Control}{Backspace}@');

  expect(await screen.findByText('Loading the people…')).toBeTruthy();

  await act(async () => {
    resolve(null);
    await promise;
  });

  expect(await screen.findByRole('option', { name: /Mira Lind/u })).toBeTruthy();
  expect(screen.queryByText(FAILURE)).toBeNull();
});
