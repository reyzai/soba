import type { BoardMessage } from '@soba/bridge';

import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { afterEach, describe, expect, it } from 'vitest';

import type { StoryPage } from '#test/render/story-page.ts';

import { config } from '#src/config.ts';
import { dropTextDrafts } from '#src/open-text.ts';
import {
  ALICE,
  BOB,
  grantTextLock,
  openRoom,
  readTextLock,
  sendToBoard,
  server,
} from '#test/render/board-server.ts';
import { user } from '#test/render/commands.ts';
import { loadPages, openBoard, renderBoard, toBoard } from '#test/render/render-board.tsx';
import { TEAMMATE, toTeammateMessage } from '#test/render/teammate.ts';
import {
  collectTextDrafts,
  findTextCover,
  INVITE,
  openEditor,
  PEOPLE,
  pressText,
  PUBLISHED_BY_BOB,
  SEATS,
  sendTextEdits,
  TEXT_EDITS_PATH,
  toTextEdit,
  waitForClosedEditor,
} from '#test/render/texts.ts';

const PULL_REQUEST_URL = 'https://github.com/example/web/pull/7';

function findField(language: string): HTMLElement {
  return screen.getByRole('textbox', { name: language });
}

// What a screen reader says after the name of the field.
function readDescription(field: HTMLElement): string {
  const ids = field.getAttribute('aria-describedby')?.split(' ') ?? [];

  return ids.map((id) => document.querySelector(`[id="${id}"]`)?.textContent ?? '').join(' ');
}

// The new texts that the page shows now, by the text that each one replaces.
function readShownTexts({ received }: StoryPage): ReadonlyMap<string, string> {
  const last = received.findLast(
    (message): message is Extract<BoardMessage, { type: 'edits' }> => message.type === 'edits',
  );

  return new Map(last?.edits.flatMap(({ texts }) => texts.map(({ from, to }) => [from, to])));
}

// Bob takes the text over while this person writes.
async function writeUntilTakeOver(page: StoryPage): Promise<HTMLElement> {
  await sendToBoard(toTeammateMessage({}));

  const editor = await openEditor(page, INVITE);

  await user.type(findField('Turkish'), ' hemen');
  await grantTextLock(TEAMMATE.id, INVITE);

  return editor;
}

async function openTextList(count: string): Promise<HTMLElement> {
  await user.click(await screen.findByRole('button', { name: count }));

  return screen.findByRole('dialog', { name: 'New texts' });
}

// Keeps the IDs of the texts that the board asks the server to remove.
function collectDropped(): readonly string[] {
  const dropped: string[] = [];

  server.use(
    http.delete<{ id: string }>(`${TEXT_EDITS_PATH}/:id`, ({ params }) => {
      dropped.push(params.id);

      return HttpResponse.json({ edits: [] });
    }),
  );

  return dropped;
}

// A draft outlives the board of its test.
afterEach(() => {
  dropTextDrafts(INVITE);
});

describe('a new text', () => {
  it('shows on the page while the person writes it, and goes to the server with Enter', async () => {
    const drafts = collectTextDrafts();
    const { full } = await openBoard();

    await openEditor(full, INVITE);
    await user.type(findField('Turkish'), ' hemen');

    await waitFor(() => {
      expect(readShownTexts(full)).toStrictEqual(new Map([['Davet et', 'Davet et hemen']]));
    });

    expect(drafts).toHaveLength(0);

    await user.keyboard('{Enter}');
    await waitForClosedEditor();

    expect(drafts).toMatchObject([
      {
        catalog: INVITE.catalog,
        key: INVITE.key,
        texts: [{ locale: 'tr', path: ['invite'], text: 'Davet et hemen' }],
      },
    ]);
  });

  it('goes to the server again without a change when the code did not take it', async () => {
    const drafts = collectTextDrafts();
    const { full } = await openBoard();

    await sendTextEdits([toTextEdit({ conflict: { text: 'Kişi ekle' } })]);
    await openEditor(full, INVITE);
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitForClosedEditor();

    expect(drafts).toMatchObject([{ texts: [{ locale: 'tr', text: 'Davet gönder' }] }]);
  });

  it('leaves the page as it was after Cancel', async () => {
    const drafts = collectTextDrafts();
    const { full } = await openBoard();

    await openEditor(full, INVITE);
    await user.type(findField('Turkish'), ' hemen');
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    await waitForClosedEditor();

    await waitFor(() => {
      expect(readShownTexts(full).size).toBe(0);
    });

    expect(drafts).toHaveLength(0);
  });

  it('of another person shows on every page in its language at once', async () => {
    const { empty, full } = await openBoard();

    await sendTextEdits([toTextEdit(), toTextEdit({ from: 'Invite', id: 2, locale: 'en' })]);

    const shown = new Map([['Davet et', 'Davet gönder']]);

    await waitFor(() => {
      expect(readShownTexts(full)).toStrictEqual(shown);
      expect(readShownTexts(empty)).toStrictEqual(shown);
    });
  });

  it('cannot be saved without a variable, until the person puts it back', async () => {
    const drafts = collectTextDrafts();
    const { full } = await openBoard();

    await openEditor(full, SEATS);
    await user.type(findField('Turkish'), '{Control>}a{/Control}{Backspace}');

    const putBack = await screen.findByRole('button', { name: 'Put {count} back' });

    await user.click(screen.getByRole('button', { name: 'Save' }));

    expect(findField('Turkish').getAttribute('aria-invalid')).toBe('true');
    expect(readDescription(findField('Turkish'))).toContain('Missing {count}.');
    expect(drafts).toHaveLength(0);

    await user.click(putBack);

    await waitFor(() => {
      expect(findField('Turkish').getAttribute('aria-invalid')).toBe('false');
    });

    await user.click(screen.getByRole('button', { name: 'Save' }));
    await waitForClosedEditor();

    expect(drafts).toMatchObject([{ texts: [{ locale: 'tr', text: '{count}' }] }]);
  });
});

describe('the editor', () => {
  it('names the form of the message that the page shows', async () => {
    collectTextDrafts();

    const { full } = await openBoard();
    const editor = await openEditor(full, PEOPLE);
    const note = within(editor).getByText('On this page');

    expect(note.parentElement?.textContent).toContain('other');
  });

  it('tells how many texts it keeps without a save, once it is closed', async () => {
    collectTextDrafts();

    const { full } = await openBoard();

    await openEditor(full, INVITE);
    await user.type(findField('Turkish'), ' hemen');

    expect(screen.queryByText('1 unsaved text')).toBeNull();

    await user.keyboard('{Escape}');
    await waitForClosedEditor();

    expect(await screen.findAllByText('1 unsaved text')).not.toHaveLength(0);
  });
});

describe('a text that another person edits', () => {
  it('cannot change until this person takes it over', async () => {
    collectTextDrafts();

    const { full } = await openBoard();

    await sendToBoard(toTeammateMessage({}));
    await grantTextLock(TEAMMATE.id, INVITE);

    const editor = await openEditor(full, INVITE);

    expect(within(editor).getByText(`${BOB.name} is editing`)).toBeDefined();
    expect(findField('Turkish').getAttribute('aria-readonly')).toBe('true');
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();

    await user.click(within(editor).getByRole('button', { name: 'Take over' }));

    await screen.findByRole('button', { name: 'Save' });

    expect(findField('Turkish').getAttribute('aria-readonly')).not.toBe('true');
  });

  it('keeps what this person wrote before the other took it over', async () => {
    const drafts = collectTextDrafts();
    const { full } = await openBoard();

    const editor = await writeUntilTakeOver(full);

    await within(editor).findByText('Your text is not saved. It stays here.');

    expect(findField('Turkish').textContent).toBe('Davet et hemen');

    await user.click(within(editor).getByRole('button', { name: 'Take over' }));
    await user.click(await screen.findByRole('button', { name: 'Save' }));
    await waitForClosedEditor();

    expect(drafts).toMatchObject([{ texts: [{ text: 'Davet et hemen' }] }]);
  });
});

describe('a text of another person that is newer than a draft', () => {
  it('shows beside the draft before this person saves', async () => {
    collectTextDrafts();

    const { full } = await openBoard();

    const editor = await writeUntilTakeOver(full);

    await sendTextEdits([toTextEdit()]);

    const notes = await within(editor).findAllByText('Davet gönder');

    expect(findField('Turkish').textContent).toBe('Davet et hemen');

    expect(notes.map((note) => note.closest('output')?.textContent)).toContain(
      `${BOB.name} has another text now, and Save replaces it: Davet gönder`,
    );
  });
});

describe('the list of the new texts', () => {
  it('names who published a text, and why it is not in the pull request', async () => {
    await openBoard();

    await sendTextEdits([
      toTextEdit({ publication: { ...PUBLISHED_BY_BOB, refusal: 'conflict' } }),
    ]);

    await user.keyboard('t');

    const list = await openTextList('1 published text');

    expect(list.textContent).toContain(`published by ${BOB.name}`);

    expect(
      within(list).getByText('Left out of the pull request. The file has another text now.'),
    ).toBeDefined();
  });

  it('publishes the texts that nobody published yet', async () => {
    const newEdit = toTextEdit({ id: 2, key: 'seats' });
    const published: unknown[] = [];

    server.use(
      http.post(`${TEXT_EDITS_PATH}/publish`, async ({ request }) => {
        published.push(await request.json());

        return HttpResponse.json({ edits: [] });
      }),
    );

    await openBoard();

    await sendTextEdits([toTextEdit({ publication: PUBLISHED_BY_BOB }), newEdit]);

    await user.keyboard('t');
    await user.click(await screen.findByRole('button', { name: 'Publish' }));

    await waitFor(() => {
      expect(published).toStrictEqual([{ ids: [newEdit.id] }]);
    });
  });

  it('offers no Publish on the board of a branch', async () => {
    await openRoom();
    renderBoard({ boards: [toBoard('branch:feat/invites')] });
    await loadPages();
    await sendTextEdits([toTextEdit()]);
    await user.keyboard('t');

    await screen.findByText('Publish is on the main board.');

    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  });

  it('drops a published text, and only takes one of a pull request off the list', async () => {
    const dropped = collectDropped();
    const pullRequest = { text: 'Yer ayır', url: PULL_REQUEST_URL };

    await openBoard();

    await sendTextEdits([
      toTextEdit({ id: 1, publication: PUBLISHED_BY_BOB }),
      toTextEdit({
        id: 2,
        key: 'seats',
        publication: { ...PUBLISHED_BY_BOB, pullRequest },
        to: 'Yer ayır',
      }),
    ]);

    await user.keyboard('t');

    const list = await openTextList('2 published texts');

    await user.click(
      within(list).getByRole('button', { name: 'Drop the Turkish text “Davet gönder”' }),
    );

    await waitFor(() => {
      expect(dropped).toStrictEqual(['1']);
    });

    await user.click(
      within(list).getByRole('button', { name: 'Remove the Turkish text “Yer ayır”' }),
    );

    await waitFor(() => {
      expect(dropped).toStrictEqual(['1', '2']);
    });
  });
});

// Opens the live board of a person in the Text mode.
async function openLiveBoard({ id, name }: typeof ALICE | typeof BOB): Promise<void> {
  await openRoom();

  renderBoard({
    boards: [{ ...toBoard(`live:${id}:0123456789abcdef`), owner: name, ownerId: id }],
  });

  await loadPages();
  await user.keyboard('t');
}

describe('a new text on the live board of a person', () => {
  it('waits for that person while no share runs', async () => {
    await openLiveBoard(BOB);
    await sendTextEdits([toTextEdit()]);
    await screen.findByText(`Waits for ${BOB.name}`);

    const list = await openTextList('1 new text');

    expect(within(list).getByText(`They wait for ${BOB.name}.`)).toBeDefined();
    expect(screen.queryByRole('button', { name: 'Publish' })).toBeNull();
  });

  it('names the command to the person themselves', async () => {
    await openLiveBoard(ALICE);
    await sendTextEdits([toTextEdit()]);

    expect(await screen.findByText(`Waits for “${config.commands.publish}”`)).toBeDefined();
  });

  it('is saved, and then in the code, while the share runs', async () => {
    await openLiveBoard(BOB);
    await sendTextEdits([toTextEdit()], { isShareRunning: true });
    await screen.findByText('Saved');
    await sendTextEdits([toTextEdit({ codeText: 'Davet gönder' })], { isShareRunning: true });
    await screen.findByText('In the code');

    const list = await openTextList('1 new text');

    expect(within(list).getByRole('heading', { name: 'In the code' })).toBeDefined();
  });

  it('is not in the code any more once its author changed it', async () => {
    await openLiveBoard(BOB);
    await sendTextEdits([toTextEdit({ codeText: 'Davet et hemen' })]);

    expect(await screen.findByText(`Waits for ${BOB.name}`)).toBeDefined();
  });

  it('says why it is not in the code', async () => {
    await openLiveBoard(BOB);

    await sendTextEdits(
      [
        toTextEdit({ codeRefusal: 'conflict' }),
        toTextEdit({ codeText: 'Ayır', id: 2, key: 'seats', to: 'Ayır' }),
      ],
      { isShareRunning: true },
    );

    await screen.findByText('1 not in the code');

    const list = await openTextList('2 new texts');

    expect(within(list).getByText('Not in the code. The file has another text now.')).toBeDefined();
  });
});

describe('a page that nobody trusts', () => {
  it('opens no editor and takes no lock by itself', async () => {
    const drafts = collectTextDrafts();
    const { full } = await openBoard();

    await full.send({ text: INVITE, type: 'text' });
    await user.keyboard('t');
    await findTextCover();
    await full.send({ text: INVITE, type: 'text' });
    await full.send({ type: 'input' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readTextLock()).toBeNull();
    expect(drafts).toHaveLength(0);
  });

  it('cannot change the message that the person opened', async () => {
    const drafts = collectTextDrafts();
    const { full } = await openBoard();

    await openEditor(full, INVITE);
    await full.send({ text: SEATS, type: 'text' });
    await user.type(findField('Turkish'), ' hemen{Enter}');
    await waitForClosedEditor();

    expect(drafts).toMatchObject([{ key: INVITE.key, texts: [{ text: 'Davet et hemen' }] }]);
  });

  it('gets no editor for a message that the Storybook does not have', async () => {
    collectTextDrafts();

    const { full } = await openBoard();

    await user.keyboard('t');
    await pressText(full, { ...INVITE, key: 'constructor' });

    expect(screen.queryByRole('dialog')).toBeNull();
    expect(readTextLock()).toBeNull();
  });
});
