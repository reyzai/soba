import { sendMenuCommand } from '@soba/desktop/scripts/send-menu-command';
import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, onTestFinished, vi } from 'vitest';

import { openRoom } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { findFrame, loadPages, openBoard, renderBoard } from '#test/render/render-board.tsx';
import { openStoryPage } from '#test/render/story-page.ts';

import { config } from './config.ts';
import { showSettingsPane } from './open-dialog.ts';
import { LONG_PAGE_HEIGHT } from './screen-size.ts';

type Viewport = (typeof config.viewports)[number];

function findViewport(name: string): Viewport {
  const viewport = config.viewports.find(({ value }) => value === name);

  if (viewport === undefined) {
    throw new Error(`The settings of the tests have no size "${name}".`);
  }

  return viewport;
}

const DESKTOP = findViewport('desktop');
const PHONE = findViewport('phone');
const TABLET = findViewport('tablet');

const KEY_STEP = 16;
const HIDDEN_HEIGHT = 700;

function readCardSizes(side: 'height' | 'width'): readonly number[] {
  const cards = [...document.querySelectorAll<HTMLElement>('.react-flow__node')];

  return cards.map(({ style }) => Number(style[side].replace('px', '')));
}

function isPressed(name: string): boolean {
  return screen.getByRole('button', { name }).getAttribute('aria-pressed') === 'true';
}

describe('The size of the pages', () => {
  it('changes with the header and goes into the address, so a link opens it', async () => {
    await openBoard();
    await user.click(screen.getByRole('button', { name: PHONE.label }));

    await waitFor(() => {
      expect(location.hash).toBe('#size=phone');
    });

    const [width = 0] = readCardSizes('width');

    expect(width).toBeGreaterThan(PHONE.width);
    expect(width).toBeLessThan(DESKTOP.width);
  });

  it('is in the address from the start, so a link always opens the size of its sender', async () => {
    localStorage.setItem('soba-view-choices', JSON.stringify({ viewport: DESKTOP.value }));
    await openBoard();

    expect(location.hash).toBe('#size=desktop');
  });

  it('changes with the menu bar of the Mac app, and keeps the full height', async () => {
    location.hash = '#size=desktop-long';
    await openBoard();

    act(() => {
      sendMenuCommand({ command: 'size', size: TABLET.value });
    });

    expect(isPressed(TABLET.label)).toBe(true);
    expect(location.hash).toBe('#size=tablet-long');
  });

  it('comes from the address, and wins over the one that the browser kept', async () => {
    localStorage.setItem('soba-view-choices', JSON.stringify({ viewport: TABLET.value }));
    location.hash = '#size=phone';
    renderBoard();
    await loadPages();

    expect(isPressed(PHONE.label)).toBe(true);
  });

  it('follows a visit of an address with another size', async () => {
    await openBoard();

    act(() => {
      location.hash = '#size=phone-long';
    });

    await waitFor(() => {
      expect(isPressed(PHONE.label)).toBe(true);
    });

    expect(isPressed('Full height')).toBe(true);
  });
});

describe('The handles of the picked card', () => {
  it('give every page a free size, and a double-click takes it back', async () => {
    location.hash = '#screen=Settings+%2F+Members&state=Full';
    await openBoard();

    const handle = await screen.findByRole('separator', { name: 'Width of Full' });

    handle.focus();
    await user.keyboard('{ArrowLeft}{ArrowLeft}');

    const width = DESKTOP.width - 2 * KEY_STEP;

    expect(new URLSearchParams(location.hash.slice(1)).get('size')).toBe(
      `desktop-${String(width)}x${String(DESKTOP.height)}`,
    );

    expect(screen.getByText(`${String(width)} x ${String(DESKTOP.height)}`)).toBeTruthy();
    expect(isPressed(DESKTOP.label)).toBe(false);

    fireEvent.doubleClick(screen.getByRole('separator', { name: 'Width of Full' }));

    await waitFor(() => {
      expect(isPressed(DESKTOP.label)).toBe(true);
    });
  });

  it('are not there for a card that nobody picked', async () => {
    await openBoard();

    expect(screen.queryByRole('separator', { name: 'Width of Full' })).toBeNull();
  });
});

describe('The full height', () => {
  it('makes the card as high as the content of its page', async () => {
    const { empty, full } = await openBoard();

    await user.click(screen.getByRole('button', { name: 'Full height' }));

    const page = { height: DESKTOP.height, width: DESKTOP.width };

    await full.send({ hiddenHeight: HIDDEN_HEIGHT, page, type: 'page-height' });
    await empty.send({ hiddenHeight: 0, page, type: 'page-height' });

    await waitFor(() => {
      const [fullHeight = 0, emptyHeight = 0] = readCardSizes('height');

      expect(fullHeight - emptyHeight).toBe(HIDDEN_HEIGHT);
    });
  });

  it('takes the height that a page told while the full height was off', async () => {
    const { full } = await openBoard();
    const page = { height: DESKTOP.height, width: DESKTOP.width };

    await full.send({ hiddenHeight: HIDDEN_HEIGHT, page, type: 'page-height' });
    await user.click(screen.getByRole('button', { name: 'Full height' }));

    await waitFor(() => {
      expect(readCardSizes('height')[0]).toBeGreaterThan(DESKTOP.height + HIDDEN_HEIGHT);
    });
  });

  it('takes the height that a page told while a person held its edge', async () => {
    location.hash = '#screen=Settings+%2F+Members&state=Full&size=desktop-long';

    const { full } = await openBoard();
    const desktop = { height: DESKTOP.height, width: DESKTOP.width };

    await full.send({ hiddenHeight: 0, page: desktop, type: 'page-height' });

    const handle = await screen.findByRole('separator', { name: 'Width of Full' });
    const page = { ...desktop, width: DESKTOP.width - KEY_STEP };

    fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    await full.send({ hiddenHeight: HIDDEN_HEIGHT, page, type: 'page-height' });
    fireEvent.keyUp(handle, { key: 'ArrowLeft' });

    await waitFor(() => {
      expect(readCardSizes('height')[0]).toBeGreaterThan(DESKTOP.height + HIDDEN_HEIGHT);
    });
  });

  it('leaves no empty room under a page that got another size while it loaded', async () => {
    location.hash = '#size=desktop-long';
    await openRoom();
    renderBoard();

    await waitFor(() => {
      expect(findFrame('Full').src).not.toBe('');
    });

    const full = openStoryPage(findFrame('Full'));
    const desktop = { height: DESKTOP.height, width: DESKTOP.width };

    await full.send({ hiddenHeight: 0, page: desktop, type: 'page-height' });
    await user.click(screen.getByRole('button', { name: PHONE.label }));

    await full.send({
      canTakePicture: false,
      error: null,
      hasMarks: false,
      pressError: null,
      type: 'load-end',
    });

    // The page tells its height at the new width a moment later.
    expect(readCardSizes('height')[0]).toBeLessThan(LONG_PAGE_HEIGHT);
  });

  it('changes a card at most once for each frame of the screen', async () => {
    location.hash = '#size=desktop-long';

    const { full } = await openBoard();
    const page = { height: DESKTOP.height, width: DESKTOP.width };
    const heights = new Set<number | undefined>();
    const card = document.querySelector('.react-flow__node');

    const observer = new MutationObserver(() => {
      heights.add(readCardSizes('height')[0]);
    });

    observer.observe(card ?? document.body, { attributeFilter: ['style'] });
    vi.useFakeTimers({ toFake: ['requestAnimationFrame'] });

    onTestFinished(() => {
      vi.useRealTimers();
      observer.disconnect();
    });

    await full.send({ hiddenHeight: 100, page, type: 'page-height' });
    await full.send({ hiddenHeight: 200, page, type: 'page-height' });
    await full.send({ hiddenHeight: HIDDEN_HEIGHT, page, type: 'page-height' });

    act(() => {
      vi.advanceTimersToNextFrame();
    });

    await waitFor(() => {
      expect(heights.size).toBe(1);
    });
  });

  it('turns on and off with Shift and H, and says so', async () => {
    await openBoard();
    await user.keyboard('{Shift>}H{/Shift}');

    await waitFor(() => {
      expect(isPressed('Full height')).toBe(true);
    });

    await user.hover(screen.getByRole('button', { name: 'Full height' }));

    expect(await screen.findByText('Full height is on')).toBeTruthy();

    await user.keyboard('{Shift>}H{/Shift}');

    expect(await screen.findByText('Full height: show each page without scrolling')).toBeTruthy();
    expect(isPressed('Full height')).toBe(false);
  });

  it('is in the list of the shortcuts', async () => {
    await openBoard();

    act(() => {
      showSettingsPane('shortcuts');
    });

    const label = await screen.findByText('Full height');

    expect(label.parentElement?.textContent).toContain('⇧H');
  });
});
