import type { FoundText } from '@soba/bridge';
import type { Catalogs } from '@soba/bridge/message-texts';
import type { PathParams } from 'msw';

import { screen, waitFor } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { expect } from 'vitest';

import type { TextDraft, TextEdit } from '#server/text-edit.ts';

import type { StoryPage } from './story-page.ts';

import { BOB, sendToBoard, server, STORY_URL } from './board-server.ts';
import { user } from './commands.ts';

const CATALOG = 'apps/web';
const COUNT = { isTag: false, text: '{count}' };

export const TEXT_EDITS_PATH = '/api/boards/:board/text-edits';

function toText(key: string, text: string): Catalogs[string]['messages'][string]['texts'][string] {
  const placeholders = text.includes(COUNT.text) ? [COUNT] : [];

  return [{ form: null, path: [key], placeholders, text }];
}

const CATALOGS: Catalogs = {
  [CATALOG]: {
    files: { de: 'messages/de.json', en: 'messages/en.json', tr: 'messages/tr.json' },
    messages: {
      invite: {
        places: 1,
        texts: {
          de: toText('invite', 'Einladen'),
          en: toText('invite', 'Invite'),
          tr: toText('invite', 'Davet et'),
        },
      },
      people: {
        places: 1,
        texts: {
          tr: [
            { form: 'one', path: ['people', 'one'], placeholders: [], text: 'Bir kişi' },
            {
              form: 'other',
              path: ['people', 'other'],
              placeholders: [COUNT],
              text: '{count} kişi',
            },
          ],
        },
      },
      seats: {
        places: 1,
        texts: {
          de: toText('seats', 'Noch {count} Plätze'),
          en: toText('seats', '{count} seats left'),
          tr: toText('seats', 'Kalan koltuk: {count}'),
        },
      },
    },
    reserved: ['{', '}'],
  },
};

const BOX = { height: 20, width: 80, x: 40, y: 30 };

// What a page answers for the text of a button, and for one with a variable.
export const INVITE: FoundText = {
  box: BOX,
  catalog: CATALOG,
  key: 'invite',
  segments: ['Davet et'],
};

export const SEATS: FoundText = {
  box: BOX,
  catalog: CATALOG,
  key: 'seats',
  segments: ['Kalan koltuk: 12'],
};

// A message with two forms, and the page shows the second one.
export const PEOPLE: FoundText = {
  box: BOX,
  catalog: CATALOG,
  key: 'people',
  segments: ['8 kişi'],
};

// A new Turkish text of Bob for the button.
export function toTextEdit(edit: Partial<TextEdit> = {}): TextEdit {
  return {
    catalog: CATALOG,
    codeRefusal: null,
    codeText: null,
    conflict: null,
    file: 'messages/tr.json',
    from: 'Davet et',
    id: 1,
    key: 'invite',
    locale: 'tr',
    path: ['invite'],
    people: [{ id: BOB.id, name: BOB.name }],
    placeholders: [],
    publication: null,
    savedAt: '2026-12-27T01:00:00.000Z',
    to: 'Davet gönder',
    ...edit,
  };
}

export const PUBLISHED_BY_BOB = {
  at: '2026-12-27T02:00:00.000Z',
  person: { id: BOB.id, name: BOB.name },
  pullRequest: null,
  refusal: null,
} as const;

export const TEXTS_URL = new URL('texts.json', STORY_URL).href;

export async function sendTextEdits(
  edits: readonly TextEdit[],
  { isShareRunning = false } = {},
): Promise<void> {
  await sendToBoard({ edits: [...edits], isShareRunning, type: 'text-edits' });
}

// Answers the messages of the Storybook, and keeps each text that the board saves.
export function collectTextDrafts(): readonly TextDraft[] {
  const drafts: TextDraft[] = [];

  server.use(
    http.get(TEXTS_URL, () => HttpResponse.json(CATALOGS)),
    http.post<PathParams, TextDraft>(TEXT_EDITS_PATH, async ({ request }) => {
      drafts.push(await request.json());

      return HttpResponse.json({ edits: [] });
    }),
  );

  return drafts;
}

export async function findTextCover(state = 'Full'): Promise<HTMLElement> {
  return screen.findByRole('button', { name: `Change a text on ${state}` });
}

// Points at a text of the page, and presses it.
export async function pressText(page: StoryPage, text: FoundText): Promise<void> {
  const cover = await findTextCover();

  await user.hover(cover);
  await page.send({ text, type: 'text' });
  await user.click(cover);
}

export async function openEditor(page: StoryPage, text: FoundText): Promise<HTMLElement> {
  await user.keyboard('t');
  await pressText(page, text);

  return screen.findByRole('dialog', { name: 'Change the text' });
}

export async function waitForClosedEditor(): Promise<void> {
  await waitFor(() => {
    expect(screen.queryByRole('dialog', { name: 'Change the text' })).toBeNull();
  });
}
