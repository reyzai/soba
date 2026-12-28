import type { MockInstance } from 'vitest';

import { act, screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ProjectAvailability } from '#server/project.ts';

import { server } from '#test/render/board-server.ts';
import { user, waitForFocus } from '#test/render/commands.ts';
import { answerSignIn, watchApp } from '#test/render/mac-app.ts';
import {
  openMenu,
  openPage,
  serveProjects,
  SHOP,
  toProject,
} from '#test/render/open-server-page.tsx';
import { toBoard } from '#test/render/render-board.tsx';

const UNAUTHORIZED = 401;

const PRESS = toProject('press-kit', { name: 'Press kit' });

let openAddress: MockInstance<(address: string | URL) => void>;

function answerAvailability(refusal: ProjectAvailability['refusal']): void {
  server.use(http.get('/api/projects/:project/availability', () => HttpResponse.json({ refusal })));
}

async function openSheet(projects = [SHOP]): Promise<HTMLElement> {
  await openPage(projects);

  await user.click(
    within(await openMenu('Shop, Acme')).getByRole('button', { name: 'Add Project…' }),
  );

  return screen.findByRole('dialog', { name: /Add Project|takes one project/u });
}

// The person comes back from the terminal, and the sheet asks the server.
function returnToWindow(): void {
  act(() => {
    globalThis.dispatchEvent(new Event('focus'));
  });
}

async function copyPrompt(): Promise<string> {
  await user.type(await screen.findByRole('textbox', { name: 'Name' }), 'Press kit{Enter}');
  await screen.findByText('Waiting for the first board…');

  return navigator.clipboard.readText();
}

function publishFirstBoard(): void {
  serveProjects([PRESS, SHOP], [toBoard(SHOP.firstBoard), toBoard(PRESS.firstBoard)]);
  returnToWindow();
}

beforeEach(() => {
  openAddress = vi.spyOn(location, 'assign');
  answerAvailability(null);
});

afterEach(() => {
  vi.restoreAllMocks();
  history.replaceState(null, '', '/');
});

describe('A new project', () => {
  it('starts in the menu of a server with one project, with the name first', async () => {
    const sheet = await openSheet();

    await waitForFocus(within(sheet).getByRole('textbox', { name: 'Name' }));

    expect(sheet.textContent).toContain('brings it to Acme');
  });

  it('gives a prompt for an agent, with an ID from the name and the address of the server', async () => {
    await openSheet();

    const prompt = await copyPrompt();

    expect(prompt).toContain('"name": "Press kit"');
    expect(prompt).toContain('"project": "press-kit"');
    expect(prompt).toContain(`"address": "${location.origin}"`);
  });

  it('gives each step to do by hand', async () => {
    await openSheet();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Basın Kiti');
    await user.click(screen.getByRole('button', { name: 'By Hand' }));
    await user.click(screen.getByRole('button', { name: 'Copy the settings' }));

    expect(JSON.parse(await navigator.clipboard.readText())).toStrictEqual({
      name: 'Basın Kiti',
      project: 'basin-kiti',
      server: { address: location.origin },
      storybooks: [{ app: '.', prefix: 'web' }],
    });
  });

  it('copies nothing before it has a name', async () => {
    await openSheet();
    await user.type(screen.getByRole('textbox', { name: 'ID' }), 'press-kit{Enter}');

    expect(screen.queryByText('Waiting for the first board…')).toBeNull();
  });

  it('asks for the new text when its ID changed after the copy', async () => {
    await openSheet();
    await copyPrompt();
    await user.type(screen.getByRole('textbox', { name: 'ID' }), '-2');

    expect(screen.getByText('You changed the ID.')).toBeTruthy();
  });
});

describe('The ID of a new project', () => {
  it('is not the one of a project in the menu', async () => {
    await openSheet([PRESS, SHOP]);
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Press kit');

    expect(await screen.findByText(/“Press kit” has this ID already/u)).toBeTruthy();
  });

  it('is not the one of a project that no menu shows', async () => {
    answerAvailability('PROJECT_EXISTS');
    await openSheet();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Press kit');

    expect(await screen.findByText(/^This ID is taken/u)).toBeTruthy();
  });

  it('follows the rules of an ID', async () => {
    await openSheet();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Live');

    expect(await screen.findByText(/^Start with a letter/u)).toBeTruthy();
  });
});

describe('A server that takes no second project', () => {
  it('says so at once while its project has no ID', async () => {
    const sheet = await openSheet([{ ...SHOP, id: null }]);

    await waitForFocus(within(sheet).getByRole('link', { name: 'Show the Steps' }));

    expect(sheet.textContent).toContain('Its first project, Shop, needs an ID');
  });

  it('says so after the name when only the server knows it', async () => {
    answerAvailability('NO_DEFAULT_PROJECT');
    await openSheet();
    await user.type(screen.getByRole('textbox', { name: 'Name' }), 'Press kit');

    await waitForFocus(await screen.findByRole('link', { name: 'Show the Steps' }));
  });
});

describe('The first board of a new project', () => {
  beforeEach(async () => {
    await openSheet();
    await copyPrompt();
    publishFirstBoard();
    await screen.findByRole('dialog', { name: 'The first board is here' });
  });

  it('opens with Return', async () => {
    await waitForFocus(screen.getByRole('button', { name: 'Open Project' }));
    await user.keyboard('{Enter}');

    expect(openAddress).toHaveBeenCalledWith('/?board=press-kit%3Abranch%3Amain');
  });

  it('stays in the menu after Escape, and the next project starts empty', async () => {
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    const menu = await openMenu('Shop, Acme');

    expect(within(menu).getByRole('option', { name: /Press kit/u })).toBeTruthy();

    await user.click(within(menu).getByRole('button', { name: 'Add Project…' }));

    expect(await screen.findByRole('textbox', { name: 'Name' })).toHaveProperty('value', '');
    expect(openAddress).not.toHaveBeenCalled();
  });
});

describe('A sheet that waits', () => {
  beforeEach(async () => {
    watchApp();
    await openSheet();
    await copyPrompt();
  });

  it('keeps its steps after Escape', async () => {
    await user.keyboard('{Escape}');

    await waitFor(() => {
      expect(screen.queryByRole('dialog')).toBeNull();
    });

    await user.click(
      within(await openMenu('Shop, Acme')).getByRole('button', { name: 'Add Project…' }),
    );

    expect(await screen.findByText('Waiting for the first board…')).toBeTruthy();
  });

  it('says that the server does not answer, and goes on by itself', async () => {
    server.use(http.get('/api/projects', () => HttpResponse.error()));
    returnToWindow();

    const status = await screen.findByText(/^No connection to/u);

    expect(status.textContent).toContain('Acme');
    expect(screen.queryByRole('button', { name: 'Sign In' })).toBeNull();

    publishFirstBoard();

    expect(await screen.findByRole('dialog', { name: 'The first board is here' })).toBeTruthy();
  });

  it('says that the sign-in ended, and goes on after the next one', async () => {
    server.use(http.get('/api/projects', () => HttpResponse.json({}, { status: UNAUTHORIZED })));

    returnToWindow();
    await user.click(await screen.findByRole('button', { name: 'Sign In' }));

    expect(screen.queryByText(/^No connection to/u)).toBeNull();

    serveProjects([PRESS, SHOP], [toBoard(SHOP.firstBoard), toBoard(PRESS.firstBoard)]);
    answerSignIn(null);

    expect(await screen.findByText('Waiting for the first board…')).toBeTruthy();

    returnToWindow();

    expect(await screen.findByRole('dialog', { name: 'The first board is here' })).toBeTruthy();
  });
});
