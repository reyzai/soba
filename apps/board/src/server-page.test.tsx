import type { MockInstance } from 'vitest';

import { render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ListedProject } from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import { BOARD, openRoom, server } from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { watchApp } from '#test/render/mac-app.ts';
import { toBoard, toScreen } from '#test/render/render-board.tsx';

import type { Stories } from './screens.ts';
import type { WatchStories } from './use-stories.ts';

import { findOpenBoard } from './boards.ts';
import { requestIcons } from './find-page-icon.ts';
import { LocalPage } from './local-page.tsx';
import { showDialog } from './open-dialog.ts';
import { findBoardAddress, findOpenProject } from './projects.ts';
import { ServerPage } from './server-page.tsx';

const NOW = new Date('2026-12-28T12:00:00.000Z');
const PUBLISHED_AT = '2026-12-28T11:55:00.000Z';
const PRESS_BOARD = 'press-kit:branch:main';
const MENU = 'Projects';

// The app draws its menu clear of the button.
const MENU_GAP_PX = 4;

// A row ends this far from the edge of its menu.
const ROW_INSET_PX = 8;

const CONFLICT = 409;
const NO_CONTENT = 204;

let openAddress: MockInstance<(address: string | URL) => void>;

function toProject(id: string, project: Partial<ListedProject> = {}): ListedProject {
  return {
    endedAt: null,
    firstBoard: `${id}:branch:main`,
    id,
    isDefault: false,
    name: id,
    openCommentCount: 0,
    publishCommand: 'npx @reyzai/soba share',
    publishedAt: PUBLISHED_AT,
    symbol: null,
    ...project,
  };
}

const SHOP = toProject('shop', { firstBoard: BOARD, isDefault: true, name: 'Shop' });
const PRESS = toProject('press-kit', { name: 'Press kit', openCommentCount: 2 });
const ADMIN = toProject('admin', { name: 'Admin' });

const ENDED = toProject('press-kit', {
  endedAt: '2026-12-07T12:00:00.000Z',
  name: 'Press kit',
  publishCommand: 'bun run share',
  publishedAt: null,
});

const STORIES: Stories = {
  flows: [],
  haveFlowsFailed: false,
  problem: null,
  screens: [toScreen(0)],
  version: null,
};

function watchStories(onRead: Parameters<WatchStories>[0]): ReturnType<WatchStories> {
  onRead(Promise.resolve(STORIES));

  return () => undefined;
}

function serveProjects(
  projects: readonly ListedProject[],
  boards: readonly PublishedBoard[],
  serverName = 'Acme',
): void {
  server.use(
    http.get('/api/boards', () => HttpResponse.json({ boards })),
    http.get('/api/projects', () => HttpResponse.json({ projects, serverName })),
  );
}

// Opens the page of the address, as the entry point does.
async function openPage(
  projects: readonly ListedProject[],
  boards = projects.flatMap(({ firstBoard, publishedAt }) =>
    publishedAt === null ? [] : [toBoard(firstBoard)],
  ),
): Promise<void> {
  serveProjects(projects, boards);
  await openRoom();

  render(
    <ServerPage
      boards={boards}
      list={{ projects: [...projects], serverName: 'Acme' }}
      openBoard={findOpenBoard(boards, findOpenProject(projects)?.firstBoard)}
      watchStories={watchStories}
    />,
  );
}

async function openMenu(name: string): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name }));

  return screen.findByRole('dialog', { name: MENU });
}

function readOptions(menu: HTMLElement): readonly string[] {
  return within(menu)
    .getAllByRole('option')
    .map(({ textContent }) => textContent);
}

beforeEach(() => {
  vi.useFakeTimers({ now: NOW, toFake: ['Date'] });
  openAddress = vi.spyOn(location, 'assign');
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

describe('The menu of the projects', () => {
  it('shows the open project first, and then the others from A to Z', async () => {
    await openPage([ADMIN, PRESS, SHOP]);

    const menu = await openMenu('Shop, Acme');

    expect(within(menu).getByText('Projects on Acme')).toBeTruthy();

    expect(readOptions(menu)).toStrictEqual([
      expect.stringMatching(/Shop.*Published 5 minutes ago.*Open/u),
      expect.stringContaining('Admin'),
      expect.stringMatching(/Press kit.*2 open comments/u),
    ]);
  });

  it('says what is new to the person, and which project has no boards', async () => {
    localStorage.setItem(
      'soba-project-visits',
      JSON.stringify({ admin: { board: 'admin:branch:main', place: '' } }),
    );

    await openPage([ADMIN, ENDED, SHOP]);

    const [shop, admin, press] = readOptions(await openMenu('Shop, Acme'));

    expect(shop).not.toContain('New');
    expect(admin).not.toContain('New');
    expect(press).toMatch(/New.*No boards/u);
  });

  it('reads the projects of now when it opens', async () => {
    await openPage([ADMIN, SHOP]);
    await screen.findByRole('button', { name: 'Shop, Acme' });
    serveProjects([ADMIN, PRESS, SHOP], [toBoard(BOARD)]);

    const menu = await openMenu('Shop, Acme');

    expect(await within(menu).findByRole('option', { name: /Press kit/u })).toBeTruthy();
  });

  it.each([
    { count: 7, hasSearch: false },
    { count: 8, hasSearch: true },
  ])('has a search above 7 projects: $count', async ({ count, hasSearch }) => {
    const others = Array.from({ length: count - 1 }, (_item, index) =>
      toProject(`project-${index}`),
    );

    await openPage([...others, SHOP]);

    const menu = await openMenu('Shop, Acme');

    expect(within(menu).queryByPlaceholderText('Find a project') !== null).toBe(hasSearch);
  });

  it.each([
    { others: [ADMIN, PRESS], title: 'without a search' },
    {
      others: [
        ADMIN,
        PRESS,
        ...Array.from({ length: 5 }, (_item, index) => toProject(`z-${index}`)),
      ],
      title: 'with a search',
    },
  ])('opens a project with the keys, $title', async ({ others }) => {
    await openPage([...others, SHOP]);

    const trigger = await screen.findByRole('button', { name: 'Shop, Acme' });

    trigger.focus();
    await user.keyboard('{Enter}');

    const menu = await screen.findByRole('dialog', { name: MENU });

    // Past the open project and Admin.
    await waitFor(() => {
      expect(menu.contains(document.activeElement)).toBe(true);
    });

    await user.keyboard('{ArrowDown}{ArrowDown}{Enter}');

    expect(openAddress).toHaveBeenCalledWith('/?board=press-kit%3Abranch%3Amain');
  });

  it('shows the ID of two projects with one name, and lets no name turn another text', async () => {
    const real = toProject('press-kit', { name: 'שלום' });
    const copy = toProject('press-kit-2', { name: 'שלום' });

    await openPage([real, copy, SHOP]);

    const menu = await openMenu('Shop, Acme');
    const [name] = within(menu).getAllByText('שלום');

    expect(readOptions(menu)).toStrictEqual([
      expect.not.stringMatching(/Shop shop/u),
      expect.stringContaining('שלום press-kit'),
      expect.stringContaining('שלום press-kit-2'),
    ]);

    expect(name?.tagName).toBe('BDI');
  });

  it('asks the Mac app for the symbols of the projects', () => {
    const calls = watchApp();

    requestIcons([toProject('press-kit', { symbol: 'newspaper' })]);

    expect(calls).toContainEqual({ command: 'draw_symbol', name: 'newspaper' });
  });
});

describe('The switch of the servers', () => {
  it('tells the project and its server above the search, and opens the menu of the app under it', async () => {
    const calls = watchApp();

    await openPage([SHOP]);

    const button = await screen.findByRole('button', { name: 'Shop, Acme' });

    expect(button.getAttribute('aria-haspopup')).toBe('menu');

    const { bottom, left } = button.getBoundingClientRect();

    await user.click(button);

    expect(calls).toStrictEqual([
      { command: 'show_server_menu', place: { x: left, y: bottom + MENU_GAP_PX } },
    ]);
  });

  it.each(['{Enter}', ' '])('opens the menu with the key "%s"', async (key) => {
    const calls = watchApp();

    await openPage([SHOP]);

    const button = await screen.findByRole('button', { name: 'Shop, Acme' });

    button.focus();
    await user.keyboard(key);

    expect(calls).toContainEqual(expect.objectContaining({ command: 'show_server_menu' }));
  });

  it('is the last row of the menu of several projects, and opens the menu of the app beside it', async () => {
    const calls = watchApp();

    await openPage([ADMIN, SHOP]);

    const menu = await openMenu('Shop, Acme');

    const row = within(menu).getByRole('button', { name: 'Servers' });
    const { right, top } = row.getBoundingClientRect();

    await user.click(row);

    expect(calls).toStrictEqual([
      { command: 'show_server_menu', place: { x: right + ROW_INSET_PX, y: top } },
    ]);
  });

  it('stands in the path while the sidebar is away', async () => {
    watchApp();
    await openPage([SHOP]);

    await user.click(await screen.findByRole('button', { name: 'Show or hide the sidebar' }));

    const path = within(screen.getByRole('navigation', { name: 'Breadcrumb' }));

    expect(path.getByRole('button', { name: 'Shop, Acme' })).toBeTruthy();
  });

  it.each([
    { hasApp: false, title: 'a browser' },
    { hasApp: true, title: 'an app without the menu' },
  ])('is no button in $title', async ({ hasApp }) => {
    if (hasApp) {
      watchApp({ hasServerMenu: false });
    }

    await openPage([SHOP]);

    const sidebar = within(await screen.findByRole('navigation', { name: 'Screens' }));

    expect(sidebar.getByText('Shop')).toBeTruthy();
    expect(sidebar.getByText('Acme')).toBeTruthy();
    expect(sidebar.queryByRole('button', { name: /Acme/u })).toBeNull();

    document.body.replaceChildren();
    await openPage([ADMIN, SHOP]);

    const menu = await openMenu('Shop, Acme');

    expect(within(menu).queryByRole('button', { name: 'Servers' })).toBeNull();
  });

  it('says that the board of this Mac has no server and no sign-in', async () => {
    const calls = watchApp();

    render(<LocalPage watchStories={watchStories} />);

    await user.click(
      await screen.findByRole('button', {
        name: /^Shop design, This (?:Mac|computer), No sign-in$/u,
      }),
    );

    expect(calls).toContainEqual(expect.objectContaining({ command: 'show_server_menu' }));
  });
});

describe('Another project', () => {
  it('opens at its first board', async () => {
    await openPage([PRESS, SHOP]);

    await user.click(
      within(await openMenu('Shop, Acme')).getByRole('option', { name: /Press kit/u }),
    );

    expect(openAddress).toHaveBeenCalledWith('/?board=press-kit%3Abranch%3Amain');
  });

  it('opens where the person left it', async () => {
    const place = '#screen=Settings+%2F+Members';

    history.replaceState(null, '', `/?board=${encodeURIComponent(PRESS_BOARD)}${place}`);
    await openPage([PRESS, SHOP]);
    await screen.findByRole('heading', { name: 'Members' });
    globalThis.dispatchEvent(new Event('pagehide'));

    const left = location.hash;

    document.body.replaceChildren();
    history.replaceState(null, '', '/');
    await openPage([PRESS, SHOP]);

    await user.click(
      within(await openMenu('Shop, Acme')).getByRole('option', { name: /Press kit/u }),
    );

    expect(left).toContain(place);
    expect(openAddress).toHaveBeenCalledWith(`/?board=press-kit%3Abranch%3Amain${left}`);
  });

  it('opens its newest board while its default branch has none', async () => {
    const live = 'press-kit:live:person-bob:0123456789abcdef';

    await openPage([PRESS, SHOP], [toBoard(BOARD), toBoard(live)]);

    await user.click(
      within(await openMenu('Shop, Acme')).getByRole('option', { name: /Press kit/u }),
    );

    expect(openAddress).toHaveBeenCalledWith(`/?${new URLSearchParams({ board: live })}`);
  });

  it('is in the search by a part of its name', async () => {
    await openPage([ADMIN, PRESS, SHOP]);
    await screen.findByRole('heading', { name: 'Members' });
    showDialog('search');
    await user.type(await screen.findByPlaceholderText('Search Shop'), 'press');

    const others = await screen.findByRole('group', { name: 'Other projects' });

    expect(within(others).getAllByRole('option')).toHaveLength(1);

    await user.click(within(others).getByRole('option', { name: 'Press kit' }));

    expect(openAddress).toHaveBeenCalledOnce();
  });
});

describe('The open project', () => {
  it('lists its own boards alone, without its ID', async () => {
    const boards = [BOARD, PRESS_BOARD, 'press-kit:branch:feat/logo'].map((name) => toBoard(name));

    history.replaceState(null, '', `/?board=${encodeURIComponent(PRESS_BOARD)}`);
    await openPage([PRESS, SHOP], boards);
    await user.click(await screen.findByRole('combobox', { name: 'Board' }));

    const list = await screen.findByRole('listbox');

    await waitFor(() => {
      expect(readOptions(list)).toStrictEqual([
        expect.stringMatching(/^main/u),
        expect.stringMatching(/^feat\/logo/u),
      ]);
    });

    expect(screen.getByText('Boards of')).toBeTruthy();
  });

  it('keeps the language of its pages apart from the other projects', async () => {
    localStorage.setItem('soba-view-choices', JSON.stringify({ locale: 'de' }));
    localStorage.setItem('soba-view-choices:press-kit', JSON.stringify({ locale: 'en' }));
    history.replaceState(null, '', `/?board=${encodeURIComponent(PRESS_BOARD)}`);
    await openPage([PRESS, SHOP]);

    const language = await screen.findByRole('combobox', { name: 'Screen language' });

    expect(language.textContent).toBe('EN');
  });
});

describe('A project without boards', () => {
  beforeEach(async () => {
    history.replaceState(null, '', '/?project=press-kit');
    await openPage([ENDED, SHOP]);
    await user.click(await screen.findByRole('button', { name: 'Remove project…' }));
  });

  it('says when its last board ended, and how to publish the next one', async () => {
    const heading = await screen.findByRole('heading', { hidden: true, name: 'No boards left' });

    expect(heading.closest('main')?.textContent).toMatch(
      /The last board of Press kit ended 3 weeks ago\./u,
    );

    expect(screen.getByText(`bun run share --server ${location.origin}`)).toBeTruthy();
  });

  it('goes away after a question, and another project opens', async () => {
    server.use(
      http.delete('/api/projects/press-kit', () => new HttpResponse(null, { status: NO_CONTENT })),
    );

    const question = await screen.findByRole('alertdialog', { name: /^Remove.*Press kit/u });

    expect(question.textContent).toContain('for everybody on Acme');

    await user.click(within(question).getByRole('button', { name: 'Remove project' }));

    await waitFor(() => {
      expect(openAddress).toHaveBeenCalledWith('/');
    });
  });

  it('stays when somebody published a board meanwhile', async () => {
    server.use(
      http.delete('/api/projects/press-kit', () =>
        HttpResponse.json({ error: 'PROJECT_HAS_BOARDS' }, { status: CONFLICT }),
      ),
    );

    await user.click(await screen.findByRole('button', { name: 'Remove project' }));

    expect(await screen.findByText(/Somebody published a board/u)).toBeTruthy();
    expect(openAddress).not.toHaveBeenCalled();
  });

  it('stays when the server does not answer', async () => {
    server.use(http.delete('/api/projects/press-kit', () => HttpResponse.error()));

    await user.click(await screen.findByRole('button', { name: 'Remove project' }));

    expect(await screen.findByText('The server did not answer. Try again.')).toBeTruthy();
    expect(openAddress).not.toHaveBeenCalled();
  });
});

describe('An empty project that is open while its menu reads the projects of now', () => {
  it.each([
    { address: '/', now: [ADMIN, SHOP], title: 'leaves when somebody removed it' },
    {
      address: '/?project=press-kit',
      now: [ENDED],
      title: 'waits for its next board when it is the only project left',
    },
    {
      address: '/?board=press-kit%3Abranch%3Amain',
      now: [ADMIN, PRESS, SHOP],
      title: 'opens its new board',
    },
  ])('$title', async ({ address, now }) => {
    history.replaceState(null, '', '/?project=press-kit');
    await openPage([ADMIN, ENDED, SHOP]);
    await screen.findByRole('heading', { name: 'No boards left' });

    serveProjects(
      now,
      now.flatMap(({ firstBoard, publishedAt }) =>
        publishedAt === null ? [] : [toBoard(firstBoard)],
      ),
    );

    await openMenu('Press kit, Acme');

    await waitFor(() => {
      expect(openAddress).toHaveBeenCalledWith(address);
    });

    // The page stays until the next one is there.
    expect(screen.getByRole('heading', { hidden: true, name: 'No boards left' })).toBeTruthy();
  });
});

describe('The open board of a project that somebody removed', () => {
  it('keeps the way to the other projects', async () => {
    await openPage([ADMIN, PRESS, SHOP]);
    await screen.findByRole('button', { name: 'Shop, Acme' });
    serveProjects([ADMIN, PRESS], [toBoard(PRESS_BOARD)]);

    const menu = await openMenu('Shop, Acme');

    await waitFor(() => {
      expect(within(menu).getAllByRole('option')).toHaveLength([ADMIN, PRESS, SHOP].length);
    });

    await user.click(within(menu).getByRole('option', { name: /Press kit/u }));

    expect(openAddress).toHaveBeenCalledWith('/?board=press-kit%3Abranch%3Amain');
  });
});

describe('The address of the server alone', () => {
  const list = [PRESS, SHOP];
  const boards = [toBoard(BOARD), toBoard(PRESS_BOARD)];

  it('opens the default project, whose settings the page has', () => {
    const openBoard = findOpenBoard(boards, findOpenProject(list)?.firstBoard);

    expect(openBoard).toBe(BOARD);
    expect(findBoardAddress({ boards, openBoard, projects: list })).toBeNull();
  });

  it.each([
    ['a server whose default project has nothing', '/', [PRESS]],
    ['the address of a project that has a board again', '/?project=press-kit', list],
  ])('leads to the address of the board for %s', (_title, address, projects) => {
    history.replaceState(null, '', address);

    const openBoard = findOpenBoard(boards, findOpenProject(projects)?.firstBoard);

    expect(findBoardAddress({ boards, openBoard, projects })).toBe(
      '/?board=press-kit%3Abranch%3Amain',
    );
  });
});
