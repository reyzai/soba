import { sendMenuCommand } from '@soba/desktop/scripts/send-menu-command';
import { writeAppearance } from '@soba/desktop/scripts/write-appearance';
import { act, screen, waitFor, within } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { openRoom, sendToBoard } from '#test/render/board-server.ts';
import { openThread, user } from '#test/render/commands.ts';
import { watchApp } from '#test/render/mac-app.ts';
import { openSettings } from '#test/render/open-settings.ts';
import { loadPages, openBoard, renderBoard, SCREEN, toBoard } from '#test/render/render-board.tsx';
import { TEAMMATE, toTeammateMessage } from '#test/render/teammate.ts';
import { toThread } from '#test/render/threads.ts';

const root = document.documentElement;

type MenuItem = 'comments' | 'full-height' | 'search' | 'settings' | 'shortcuts';

function pressMenuItem(command: MenuItem): void {
  act(() => {
    sendMenuCommand({ command });
  });
}

describe('The color of the app', () => {
  it('is neutral until the person picks one', async () => {
    renderBoard();

    const settings = within(await openSettings());

    expect(settings.getByRole('radio', { checked: true, name: 'Neutral' })).toBeTruthy();
    expect(root.dataset['tinted']).toBeUndefined();
  });

  it('shows at once, and one press on Neutral takes it back', async () => {
    renderBoard();

    const settings = within(await openSettings());

    await user.click(settings.getByRole('radio', { name: 'Green' }));

    expect(root.dataset['tinted']).toBe('');
    expect(root.style.getPropertyValue('--hue')).toBe('150');
    expect(root.style.getPropertyValue('--tint')).toBe('60%');

    await user.click(settings.getByRole('radio', { name: 'Neutral' }));

    expect(root.dataset['tinted']).toBeUndefined();
    expect(root.style.getPropertyValue('--hue')).toBe('');
    expect(root.style.getPropertyValue('--tint')).toBe('');
  });

  it('can be any hue at any tint', async () => {
    renderBoard();

    const settings = within(await openSettings());

    await user.click(settings.getByRole('radio', { name: 'Blue' }));
    settings.getByRole('slider', { name: 'Hue' }).focus();
    await user.keyboard('{ArrowRight}');
    settings.getByRole('slider', { name: 'Tint' }).focus();
    await user.keyboard('{End}');

    expect(root.style.getPropertyValue('--hue')).toBe('256');
    expect(root.style.getPropertyValue('--tint')).toBe('100%');
    expect(settings.getByText('Custom')).toBeTruthy();
    expect(settings.queryByRole('radio', { checked: true })).toBeNull();
  });

  it('follows another tab of the browser', () => {
    localStorage.setItem('soba-settings', JSON.stringify({ hue: 25, tintPercent: 40 }));
    globalThis.dispatchEvent(new StorageEvent('storage', { key: 'soba-settings' }));

    expect(root.style.getPropertyValue('--hue')).toBe('25');
    expect(root.style.getPropertyValue('--tint')).toBe('40%');
  });
});

describe('The appearance', () => {
  it('goes to the board and leaves the theme of the pages', async () => {
    await openBoard();

    const settings = within(await openSettings());

    await user.click(settings.getByRole('button', { name: 'Dark' }));

    expect(root.dataset['appearance']).toBe('dark');
    expect(document.querySelector('iframe')?.style.colorScheme).toBe('light');

    await user.click(settings.getByRole('button', { name: 'System' }));

    expect(root.dataset['appearance']).toBeUndefined();
  });

  it('is that of the app in the Mac app, and follows its menu bar', async () => {
    watchApp();
    writeAppearance('light');
    renderBoard();

    const settings = within(await openSettings());

    expect(settings.getByRole('button', { name: 'Light', pressed: true })).toBeTruthy();

    writeAppearance('dark');

    expect(await settings.findByRole('button', { name: 'Dark', pressed: true })).toBeTruthy();
  });

  it('asks the Mac app for another look, and keeps none of its own', async () => {
    const calls = watchApp();

    renderBoard();

    const settings = within(await openSettings());

    await user.click(settings.getByRole('button', { name: 'Dark' }));

    expect(calls).toStrictEqual([{ appearance: 'dark', command: 'set_appearance' }]);
    expect(root.dataset['appearance']).toBeUndefined();
    expect(settings.getByRole('button', { name: 'System', pressed: true })).toBeTruthy();
  });
});

describe('The settings of the board', () => {
  it('hide the cursors of the others', async () => {
    await openBoard();
    await sendToBoard(toTeammateMessage({}));

    await sendToBoard({
      cursor: {
        screen: JSON.stringify({ canvas: SCREEN, page: null, viewport: 'desktop' }),
        x: 1,
        y: 1,
      },
      id: TEAMMATE.id,
      type: 'cursor',
    });

    expect(await screen.findByText(TEAMMATE.name)).toBeTruthy();

    const settings = within(await openSettings('Board'));

    await user.click(settings.getByRole('switch', { name: 'Show the cursors of others' }));

    await waitFor(() => {
      expect(screen.queryByText(TEAMMATE.name)).toBeNull();
    });
  });

  it('hide the comments, but not in the Comment mode', async () => {
    await openBoard([toThread({ id: 81 })]);
    await screen.findByRole('button', { name: /^Comment by/u });

    const settings = within(await openSettings('Board'));

    await user.click(settings.getByRole('switch', { name: 'Show comments on the pages' }));
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /^Comment by/u })).toBeNull();
    });

    await user.keyboard('c');

    expect(await screen.findByRole('button', { name: /^Comment by/u })).toBeTruthy();
  });

  it('bring the first view back', async () => {
    location.hash = '#size=phone';
    renderBoard();
    await loadPages();

    const settings = within(await openSettings('Board'));

    await user.click(settings.getByRole('button', { name: 'Reset' }));

    await waitFor(() => {
      expect(location.hash).toBe('#size=desktop');
    });
  });

  it('are about this person alone on a board without a server', async () => {
    renderBoard({ boards: [] });

    const settings = within(await openSettings('Board'));

    // Nobody else has a cursor there.
    expect(settings.getByRole('switch', { name: 'Show comments on the pages' })).toBeTruthy();
    expect(settings.queryByRole('switch', { name: /cursor/u })).toBeNull();
    expect(settings.getByRole('button', { name: 'Reset' })).toBeTruthy();
  });
});

it('names React Flow and leads to the licenses of all parts, and the canvas has no mark of it', async () => {
  await openBoard();

  expect(screen.queryByRole('link', { name: /React Flow/u })).toBeNull();

  const settings = within(await openSettings('Board'));
  const project = settings.getByRole('link', { name: 'React Flow' });
  const licenses = settings.getByRole('link', { name: 'Show all licenses' });

  expect(project.getAttribute('href')).toBe('https://reactflow.dev');
  // A new page. In the Mac app the default browser shows it, and the board stays.
  expect(licenses.getAttribute('target')).toBe('_blank');
  expect(licenses.getAttribute('href')).toBe('/THIRD-PARTY-NOTICES.txt');
});

it('closes only the upper one of two dialogs with Escape', async () => {
  await openBoard([toThread({ id: 82 })]);
  await user.type(await openThread('Wrong colour'), 'My answer');
  await openSettings();
  await sendToBoard({ id: 82, type: 'thread-deleted' });
  await screen.findByRole('alertdialog');
  await user.keyboard('{Escape}');

  expect(screen.getByRole('alertdialog')).toBeTruthy();
  expect(screen.getByRole('dialog', { hidden: true, name: 'Settings' })).toBeTruthy();
});

describe('The menu bar of the Mac app', () => {
  it('opens the settings at the pane that the person saw last', async () => {
    renderBoard({ boards: [toBoard('branch:main')] });
    await screen.findByRole('navigation', { name: 'Screens' });
    pressMenuItem('shortcuts');

    expect(await screen.findByRole('tab', { name: 'Shortcuts', selected: true })).toBeTruthy();
    expect(screen.getByText('Move the canvas')).toBeTruthy();

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    pressMenuItem('settings');

    expect(await screen.findByRole('tab', { name: 'Shortcuts', selected: true })).toBeTruthy();
  });

  it('does nothing under an open dialog', async () => {
    renderBoard({ boards: [toBoard('branch:main')] });
    await openSettings();
    pressMenuItem('full-height');
    pressMenuItem('comments');
    pressMenuItem('search');

    expect(screen.getByRole('dialog', { name: 'Settings' })).toBeTruthy();
    expect(location.hash).toBe('#size=desktop');

    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    expect(screen.queryByRole('complementary', { name: 'Comments' })).toBeNull();
  });

  it('turns the full height on and off', async () => {
    await openRoom();
    renderBoard();
    await loadPages();
    pressMenuItem('full-height');

    expect(location.hash).toBe('#size=desktop-long');

    pressMenuItem('full-height');

    expect(location.hash).toBe('#size=desktop');
  });
});
