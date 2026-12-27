import { screen, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { expect, it } from 'vitest';

import { server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { openBoard } from '#test/render/render-board.tsx';
import { findTextCover, TEXTS_URL } from '#test/render/texts.ts';

const FAILURE = /^The texts did not load/u;
const NOT_FOUND = 404;
const SERVER_ERROR = 500;

function answerTexts(status: number): void {
  server.use(http.get(TEXTS_URL, () => new HttpResponse(null, { status })));
}

it('says when the message files did not load, and not when the Storybook has none', async () => {
  answerTexts(SERVER_ERROR);
  await openBoard();
  await user.keyboard('t');

  expect(await screen.findByText(FAILURE)).toBeTruthy();

  answerTexts(NOT_FOUND);
  await user.keyboard('h');
  await user.keyboard('t');
  await findTextCover();

  await waitFor(() => {
    expect(screen.queryByText(FAILURE)).toBeNull();
  });
});
