import { act, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { ALICE } from '#test/render/board-server.ts';
import {
  allowBrowserScreen,
  readFullViewCard,
  setBrowserScreen,
} from '#test/render/browser-screen.ts';
import { openThread, readMode, user, waitForFocus } from '#test/render/commands.ts';
import { loadPages, openBoard, renderBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';

import { showDialog } from './open-dialog.ts';

async function leaveBrowserScreen(): Promise<void> {
  await act(async () => {
    setBrowserScreen(null);
    document.dispatchEvent(new Event('fullscreenchange'));
    await Promise.resolve();
  });
}

async function openFullView(): Promise<void> {
  allowBrowserScreen();
  await user.keyboard('f');

  await waitFor(() => {
    expect(readFullViewCard()).toBeDefined();
  });
}

function readCanvasPlace(): string | undefined {
  return document.querySelector<HTMLElement>('.react-flow__viewport')?.style.transform;
}

// Safari and the Mac app give the board such a turn, at the frame of the story.
async function sendWheel(element: Element): Promise<void> {
  await act(async () => {
    element.dispatchEvent(
      new WheelEvent('wheel', { bubbles: true, cancelable: true, deltaX: 40, deltaY: 40 }),
    );

    await Promise.resolve();
  });
}

afterEach(() => {
  setBrowserScreen(null);
});

describe('A story that asks for a canvas action', () => {
  it('gets it only while its page has the focus', async () => {
    const { full } = await openBoard();

    await full.send({ action: 'interact', type: 'action' });

    expect(readMode()).toBe('hand');

    act(() => {
      full.frame.focus();
    });

    await full.send({ action: 'interact', type: 'action' });

    await waitFor(() => {
      expect(readMode()).toBe('interact');
    });
  });

  it('leaves the focus and the mode of a person who writes a comment', async () => {
    const { full } = await openBoard([toThread({ id: 31 })]);

    await user.keyboard('c');

    const field = await openThread('Wrong colour');

    await waitForFocus(field);
    await full.send({ action: 'hand', type: 'action' });
    await full.send({ action: 'full-screen', type: 'action' });
    await full.send({ action: 'search', type: 'action' });

    expect(readMode()).toBe('comment');
    expect(readFullViewCard()).toBeUndefined();
    expect(document.activeElement).toBe(field);
  });

  it('zooms the canvas only while the person is in its page', async () => {
    const { full } = await openBoard();
    const level = screen.getByRole('button', { name: /^Zoom to 100%/u }).textContent;

    await full.send({ deltaY: -10, isPinch: true, type: 'zoom', x: 10, y: 10 });

    expect(screen.getByRole('button', { name: /^Zoom to 100%/u }).textContent).toBe(level);
  });
});

describe('A turn of the wheel that a story does not use', () => {
  it('leaves the canvas where it is', async () => {
    const { full } = await openBoard();
    const place = readCanvasPlace();

    await user.keyboard('v');
    await sendWheel(full.frame);

    expect(readCanvasPlace()).toBe(place);

    await sendWheel(screen.getByRole('heading', { name: 'Full' }));

    expect(readCanvasPlace()).not.toBe(place);
  });
});

describe('Escape while the browser shows a page in full screen', () => {
  it('ends the Comment mode first, and the full screen with the next press', async () => {
    await openBoard();
    await openFullView();
    await user.keyboard('c');
    await screen.findByRole('button', { name: 'Comment on Full' });

    // The browser keeps the key and leaves its full screen.
    await leaveBrowserScreen();

    expect(readMode()).toBe('hand');
    expect(readFullViewCard()).toBeDefined();

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(readFullViewCard()).toBeUndefined();
    });
  });

  it('closes an open thread first', async () => {
    await openBoard([toThread({ id: 32 })]);
    await openFullView();
    await user.keyboard('c');
    await openThread('Wrong colour');
    await leaveBrowserScreen();

    await waitFor(() => {
      expect(screen.queryByRole('textbox', { name: 'Reply' })).toBeNull();
    });

    expect(readMode()).toBe('comment');
    expect(readFullViewCard()).toBeDefined();
  });

  it('closes an open dialog first', async () => {
    await openBoard();
    await openFullView();

    act(() => {
      showDialog('settings');
    });

    await screen.findByRole('dialog', { name: 'Settings' });
    await leaveBrowserScreen();

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    expect(readFullViewCard()).toBeDefined();
  });

  it('leaves the page, the thread and an open question as they are', async () => {
    await openBoard([toThread({ comments: [toComment({ author: ALICE, id: 35 })], id: 35 })]);
    await openFullView();
    await user.keyboard('c');
    await openThread('Wrong colour');
    await user.click(screen.getByRole('button', { name: 'Edit or delete' }));
    await user.click(await screen.findByRole('menuitem', { name: 'Delete' }));
    await screen.findByRole('alertdialog');
    await leaveBrowserScreen();

    expect(screen.getByRole('alertdialog')).toBeTruthy();
    expect(screen.getByRole('textbox', { hidden: true, name: 'Reply' })).toBeTruthy();
    expect(readFullViewCard()).toBeDefined();
  });

  it('ends the full screen of a person who does not comment', async () => {
    await openBoard();
    await openFullView();
    await leaveBrowserScreen();

    expect(readFullViewCard()).toBeUndefined();
  });
});

it('keeps the full screen and the Comment mode when a person switches to the view of a comment', async () => {
  const view = { locale: 'tr', theme: 'light', viewport: 'phone' };

  await openBoard([toThread({ id: 33, view })]);
  await openFullView();
  await user.keyboard('c');
  await openThread('Wrong colour');
  await user.click(screen.getByRole('button', { name: 'See as written' }));

  await waitFor(() => {
    expect(screen.queryByRole('button', { name: 'See as written' })).toBeNull();
  });

  expect(readMode()).toBe('comment');
  expect(readFullViewCard()).toBeDefined();
  expect(screen.getByRole('textbox', { name: 'Reply' })).toBeTruthy();
});

it('goes to a state after a double-click on its card', async () => {
  await openBoard();
  await user.dblClick(screen.getByRole('link', { name: 'Open Empty in a new tab' }));

  expect(location.hash).toBe('#screen=Settings+%2F+Members&state=Empty&size=desktop');
});

it('stays where it is after a double-click on a word of a comment', async () => {
  await openBoard([toThread({ id: 34 })]);
  await openThread('Wrong colour');
  await user.dblClick(screen.getAllByText('Wrong colour').at(-1) ?? document.body);

  expect(location.hash).toBe('#size=desktop');
});

it('keeps C from the story on the board of a computer too', async () => {
  renderBoard({ boards: [] });

  const { full } = await loadPages();
  const key = new KeyboardEvent('keydown', { cancelable: true, key: 'c' });

  document.body.dispatchEvent(key);

  expect(key.defaultPrevented).toBe(true);

  await waitFor(() => {
    expect(full.received).toContainEqual({ hasComments: true, mode: 'comment', type: 'mode' });
  });
});
