import type { BoundFunctions, queries } from '@testing-library/react';

import { sendSessionEnd } from '@soba/desktop/scripts/send-session-end';
import { act, render, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { beforeEach, describe, expect, it } from 'vitest';

import { EmptyBoard } from '#src/empty-board.tsx';
import { ALICE, closeRoom, openRoom, server, THREADS_PATH } from '#test/render/board-server.ts';
import { openThread, user } from '#test/render/commands.ts';
import {
  answerSignIn,
  answerSignOut,
  failSignIn,
  failSignOut,
  watchApp,
} from '#test/render/mac-app.ts';
import { openBoard, renderBoard } from '#test/render/render-board.tsx';
import { toThread } from '#test/render/threads.ts';

const TOKEN_EXPIRED = 3000;
const NOT_SIGNED_OUT = 'The app could not sign you out. Try again.';

function refuseRequest(): Response {
  return HttpResponse.json({}, { status: 401 });
}

async function findSignIn(): Promise<HTMLElement> {
  return screen.findByRole('button', { name: 'Sign in' });
}

async function openSignOutDialog(): Promise<BoundFunctions<typeof queries>> {
  await user.click(await screen.findByRole('button', { name: `${ALICE.name}, you` }));
  await user.click(await screen.findByRole('menuitem', { name: 'Sign out' }));

  return within(await screen.findByRole('alertdialog', { name: 'Sign out on this Mac?' }));
}

describe('A session that ended, in the Mac app', () => {
  beforeEach(watchApp);

  it('starts again without a reload, and keeps the text that nobody sent', async () => {
    await openBoard([toThread({ id: 31 })]);

    await user.type(await openThread('Wrong colour'), 'Half a comment');
    await closeRoom(TOKEN_EXPIRED);
    await user.click(await findSignIn());

    expect(screen.getByText('Continue in your browser')).toBeTruthy();

    server.resetHandlers();
    answerSignIn(null);

    expect(await screen.findByRole('button', { name: `${ALICE.name}, you` })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();

    // The press on Sign in closed the thread.
    const field = await openThread('Wrong colour');

    expect(field.textContent).toBe('Half a comment');
  });

  it.each([
    { kind: 'signInFailed', text: 'The sign-in did not finish' },
    { kind: 'accountRefused', text: 'This account has no access' },
    { kind: 'signedOut', text: 'Signed out' },
  ] as const)('can be tried again after $kind', async ({ kind, text }) => {
    await openRoom();
    renderBoard();
    await closeRoom(TOKEN_EXPIRED);
    await user.click(await findSignIn());
    answerSignIn({ kind });

    expect(await screen.findByText(text)).toBeTruthy();
    expect(await findSignIn()).toBeTruthy();
  });

  it('can be tried again when the request did not reach the app', async () => {
    await openRoom();
    renderBoard();
    await closeRoom(TOKEN_EXPIRED);
    await user.click(await findSignIn());
    failSignIn();

    expect(await screen.findByText('The sign-in did not finish')).toBeTruthy();
  });

  it('waits for the last press, which cancels the one before', async () => {
    await openRoom();
    renderBoard();
    await closeRoom(TOKEN_EXPIRED);
    await user.click(await findSignIn());
    await user.click(await findSignIn());

    expect(screen.getByText('Continue in your browser')).toBeTruthy();
  });

  it('shows when the app tells it', async () => {
    await openRoom();
    renderBoard();
    await screen.findByRole('button', { name: `${ALICE.name}, you` });

    act(sendSessionEnd);

    expect(await findSignIn()).toBeTruthy();
  });

  it('shows when the server refuses a comment, and keeps its text', async () => {
    server.use(http.post(`${THREADS_PATH}/:id/comments`, refuseRequest));

    await openBoard([toThread({ id: 32 })]);

    const field = await openThread('Wrong colour');

    await user.type(field, 'I agree{Enter}');

    expect(
      await screen.findByText('You are signed out. Sign in, then send it again.'),
    ).toBeTruthy();

    expect(await findSignIn()).toBeTruthy();
    expect(field.textContent).toBe('I agree');
  });
});

describe('A board that opens without a session, in the Mac app', () => {
  it('asks the app for a sign-in', async () => {
    const calls = watchApp();

    render(
      <EmptyBoard
        hasServer
        stories={{
          flows: [],
          haveFlowsFailed: false,
          problem: 'signed-out',
          screens: [],
          version: null,
        }}
      />,
    );

    await user.click(screen.getByRole('button', { name: 'Sign in again' }));

    expect(calls).toStrictEqual([{ command: 'renew_session' }]);
  });
});

describe('A session that ended while the computer slept', () => {
  it('shows after the first connection that does not open', async () => {
    await openRoom();
    renderBoard();
    server.use(http.get('/api/boards', refuseRequest));
    await closeRoom();

    expect(await screen.findByText('Signed out. Reload the page')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in' })).toBeNull();
  });
});

describe('A sign-out in the Mac app', () => {
  beforeEach(watchApp);

  it('says that the browser stays signed in, and waits for the person', async () => {
    const calls = watchApp();

    await openRoom();
    renderBoard();

    const dialog = await openSignOutDialog();

    expect(dialog.getByText(/Your browser stays signed in/u)).toBeTruthy();
    expect(dialog.queryByText(/not sent/u)).toBeNull();

    await user.click(dialog.getByRole('button', { name: 'Cancel' }));

    await waitFor(() => {
      expect(screen.queryByRole('alertdialog')).toBeNull();
    });

    expect(calls).toStrictEqual([]);
  });

  it('warns about a comment that nobody sent', async () => {
    await openBoard([toThread({ id: 33 })]);
    await user.type(await openThread('Wrong colour'), 'Half a comment');

    const dialog = await openSignOutDialog();

    expect(dialog.getByText(/You have a comment that is not sent/u)).toBeTruthy();
  });

  it('tells when the app could not do it', async () => {
    const calls = watchApp();

    await openRoom();
    renderBoard();

    const dialog = await openSignOutDialog();

    await user.click(dialog.getByRole('button', { name: 'Sign out' }));

    expect(calls).toStrictEqual([{ command: 'sign_out' }]);

    answerSignOut(false);

    expect(await dialog.findByText(NOT_SIGNED_OUT)).toBeTruthy();
  });

  it('tells when the request did not reach the app', async () => {
    watchApp();
    await openRoom();
    renderBoard();

    const dialog = await openSignOutDialog();

    await user.click(dialog.getByRole('button', { name: 'Sign out' }));
    failSignOut();

    expect(await dialog.findByText(NOT_SIGNED_OUT)).toBeTruthy();
  });
});
