import { cleanup, screen, waitFor, within } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { user } from '#test/render/commands.ts';
import {
  findFrame,
  openBoard,
  renderBoard,
  toBoard,
  toScreen,
  toStateId,
} from '#test/render/render-board.tsx';
import { changeSystemTheme, changeWindowWidth } from '#test/render/window-settings.ts';

async function findSidebar(): Promise<HTMLElement> {
  return screen.findByRole('navigation', { name: 'Screens' });
}

const DESKTOP_WIDTH = 1024;
const PHONE_WIDTH = 390;

async function expectScreenTheme(theme: 'dark' | 'light'): Promise<void> {
  await waitFor(() => {
    expect(findFrame('Full').src).toContain(`theme:${theme}`);
  });
}

afterEach(() => {
  changeSystemTheme('light');
  changeWindowWidth(DESKTOP_WIDTH);
});

it('gives the theme of the switch to the screens on the canvas', async () => {
  await openBoard();
  await user.click(screen.getByRole('button', { name: 'Dark' }));

  await waitFor(() => {
    expect(findFrame('Full').src).toContain('theme:dark');
  });

  expect(findFrame('Full').style.colorScheme).toBe('dark');
});

it('shows the screens in the theme of the system, until the person chooses one', async () => {
  await openBoard();

  changeSystemTheme('dark');

  await expectScreenTheme('dark');

  changeSystemTheme('light');

  await expectScreenTheme('light');
  await user.click(screen.getByRole('button', { name: 'Dark' }));
  await expectScreenTheme('dark');

  changeSystemTheme('dark');
  changeSystemTheme('light');

  await expectScreenTheme('dark');
});

async function pickLanguage(name: string): Promise<void> {
  await user.click(screen.getByRole('combobox', { name: 'Screen language' }));
  await user.click(await screen.findByRole('option', { name: new RegExp(`^${name}`, 'u') }));
}

it('opens with dark screens on a dark system', async () => {
  changeSystemTheme('dark');
  renderBoard();

  await expectScreenTheme('dark');
});

it('keeps no theme when the person chose only a language', async () => {
  await openBoard();
  await pickLanguage('English');

  changeSystemTheme('dark');

  await expectScreenTheme('dark');

  expect(findFrame('Full').src).toContain('locale:en');
});

it('opens the search from the sidebar', async () => {
  renderBoard();

  const sidebar = within(await findSidebar());

  await user.click(sidebar.getByRole('button', { name: /^Search/u }));

  expect(
    await screen.findByRole('combobox', { name: 'Search flows, pages and states' }),
  ).toBeTruthy();
});

it('shows the states of the open page only', async () => {
  renderBoard({ screens: [toScreen(0), { ...toScreen(0), path: ['Settings', 'Invites'] }] });

  const sidebar = within(await findSidebar());
  const page = sidebar.getByRole('link', { name: /^Invites/u });

  expect(sidebar.getAllByRole('link', { name: 'Full' })).toHaveLength(1);
  expect(page.textContent).toBe('Invites2 states');

  await user.click(page);

  await waitFor(() => {
    expect(page.getAttribute('aria-current')).toBe('page');
  });

  expect(sidebar.getAllByRole('link', { name: 'Full' })).toHaveLength(1);
});

it('folds a section, and tells how many states it hides', async () => {
  renderBoard();

  const sidebar = within(await findSidebar());
  const section = sidebar.getByRole('button', { expanded: true, name: 'Settings' });

  expect(sidebar.getByRole('link', { name: 'Full' })).toBeTruthy();

  await user.click(section);

  expect(section.getAttribute('aria-expanded')).toBe('false');
  expect(section.textContent).toBe('Settings2 states');

  await waitFor(() => {
    expect(sidebar.queryByRole('link', { name: 'Full' })).toBeNull();
  });
});

it('closes the sidebar of a narrow window after a pick in the search', async () => {
  changeWindowWidth(PHONE_WIDTH);
  renderBoard();
  await user.click(await screen.findByRole('button', { name: 'Show or hide the sidebar' }));

  const sidebar = await screen.findByRole('dialog', { name: 'Screens' });

  await user.click(within(sidebar).getByRole('button', { name: /^Search/u }));
  await user.click(await screen.findByRole('option', { name: 'Settings / Members' }));

  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: 'Screens' })).toBeNull();
  });
});

it('shows the flows beside the screens, and the list of the place that is open', async () => {
  const step = { action: 'Go', from: toStateId('Full'), to: toStateId('Empty') };

  renderBoard({ flows: [{ name: 'Setup', steps: [step] }] });
  await findSidebar();

  expect(screen.getByRole('tab', { name: 'Screens', selected: true })).toBeTruthy();

  await user.click(screen.getByRole('tab', { name: 'Flows' }));

  expect(screen.getByRole('tab', { name: 'Flows', selected: true })).toBeTruthy();

  await user.click(screen.getByRole('link', { name: 'Setup' }));
  await user.click(screen.getByRole('tab', { name: 'Screens' }));

  // A person who only looks at the other list stays in the flow.
  expect(location.hash).toBe('#flow=Setup&size=desktop');
});

it('has no tabs on a board of a computer without flows', async () => {
  renderBoard({ boards: [] });
  await findSidebar();

  expect(screen.queryByRole('tablist')).toBeNull();
});

it('offers the other boards only when there are any', async () => {
  renderBoard();
  await findSidebar();

  expect(screen.queryByRole('button', { name: /^Branch:/u })).toBeNull();

  cleanup();
  renderBoard({ boards: [toBoard('branch:main'), toBoard('branch:other')] });

  expect(await screen.findByRole('button', { name: /^Branch: main/u })).toBeTruthy();
});
