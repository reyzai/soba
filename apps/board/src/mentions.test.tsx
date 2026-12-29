import { screen, waitFor, within } from '@testing-library/react';
import { HttpResponse } from 'msw';
import { http } from 'msw/http';
import { describe, expect, it } from 'vitest';

import type { ProjectPerson } from '#server/people-list.ts';
import type { ReplyDraft, Thread } from '#server/thread.ts';

import { MAX_TEXT_LENGTH, REPLY_DRAFT } from '#server/thread.ts';
import {
  ALICE,
  closeRoom,
  openRoom,
  sendToBoard,
  server,
  setPeople,
  THREADS_PATH,
} from '#test/render/board-server.ts';
import {
  findNewCommentField,
  openCommentList,
  openThread,
  pressPage,
  user,
} from '#test/render/commands.ts';
import { loadPages, openBoard, renderBoard } from '#test/render/render-board.tsx';
import { toComment, toThread } from '#test/render/threads.ts';

const PEOPLE_PATH = '/api/boards/:board/people';
const REPLIES_PATH = `${THREADS_PATH}/:id/comments`;

const MENTION_ID = 55;
const FIRST_PIN_ID = 60;

const GOKCE: ProjectPerson = { id: 'person-gokce', name: 'Gökçe Yıldız' };
const MIRA: ProjectPerson = { id: 'person-mira', name: 'Mira Lind' };

const MENTION_OF_ALICE = { id: ALICE.id, kind: 'person', name: ALICE.name, start: 0 } as const;

function toMentionOfAlice(id: number): Thread {
  return toThread({
    comments: [
      toComment({ id, mentions: [MENTION_OF_ALICE], text: '@Alice Adams you wrote this one' }),
    ],
    id,
  });
}

// The replies that the server took.
function takeReplies(thread: Thread): readonly ReplyDraft[] {
  const replies: ReplyDraft[] = [];

  server.use(
    http.post(REPLIES_PATH, async ({ request }) => {
      replies.push(REPLY_DRAFT.parse(await request.json()));

      return HttpResponse.json({ thread }, { status: 201 });
    }),
  );

  return replies;
}

async function openPeopleList(): Promise<HTMLElement> {
  setPeople([MIRA, GOKCE, { id: ALICE.id, name: ALICE.name }]);
  await openBoard([toThread({ id: 51 })]);

  return openThread('Wrong colour');
}

describe('The list after an "@"', () => {
  it('has the people of the project without the person at the board', async () => {
    await user.type(await openPeopleList(), 'Look @');

    await screen.findByRole('option', { name: /Gökçe Yıldız/u });

    const texts = screen.getAllByRole('option').map(({ textContent }) => textContent);

    expect(texts.join(' ')).toMatch(/Mira Lind.*Gökçe Yıldız/u);

    expect(screen.queryByRole('option', { name: /Alice Adams/u })).toBeNull();
  });

  it('puts a person into the comment, who is one block and goes to the server', async () => {
    const replies = takeReplies(toThread({ id: 51 }));
    const field = await openPeopleList();

    await user.type(field, 'Look @gokce');
    await screen.findByRole('option', { name: /Gökçe Yıldız/u });
    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(field.textContent).toBe('Look @Gökçe Yıldız ');
    });

    expect(screen.queryByRole('option')).toBeNull();

    await user.keyboard('please{Enter}');

    await waitFor(() => {
      expect(replies).toHaveLength(1);
    });

    expect(replies[0]).toMatchObject({
      mentions: [{ id: GOKCE.id, kind: 'person', name: GOKCE.name, start: 5 }],
      text: 'Look @Gökçe Yıldız please',
    });
  });

  it('tells two people with one name apart', async () => {
    setPeople([
      { email: 'mira@lumen.example', id: 'person-one', name: 'Mira Lind' },
      { email: 'mira@acme.example', id: 'person-two', name: 'Mira Lind' },
    ]);

    await openBoard([toThread({ id: 52 })]);
    await user.type(await openThread('Wrong colour'), '@mira');

    expect(await screen.findByRole('option', { name: /mira@lumen\.example/u })).toBeTruthy();
    expect(screen.getByRole('option', { name: /mira@acme\.example/u })).toBeTruthy();
  });

  it('says that nobody has the name, and the next Enter but one sends it as text', async () => {
    const replies = takeReplies(toThread({ id: 51 }));
    const field = await openPeopleList();

    await user.type(field, 'Thanks @jonas');

    expect(await screen.findByText('Nobody here is called “jonas”.')).toBeTruthy();

    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(screen.queryByText('Nobody here is called “jonas”.')).toBeNull();
    });

    expect(replies).toHaveLength(0);

    await user.keyboard('{Enter}');

    await waitFor(() => {
      expect(replies).toHaveLength(1);
    });

    expect(replies[0]).toMatchObject({ mentions: [], text: 'Thanks @jonas' });
  });

  it('stays closed after an Escape until the next "@"', async () => {
    const field = await openPeopleList();

    await user.type(field, 'Look @mir');
    await screen.findByRole('option', { name: /Mira Lind/u });
    await user.keyboard('{Escape}a li');

    expect(field.textContent).toBe('Look @mira li');
    expect(screen.queryByRole('option')).toBeNull();

    await user.keyboard('nd @gok');

    expect(await screen.findByRole('option', { name: /Gökçe Yıldız/u })).toBeTruthy();
  });

  it('opens again at the same place once the "@" was gone', async () => {
    const field = await openPeopleList();

    await user.type(field, '@');
    await screen.findByRole('option', { name: /Mira Lind/u });
    await user.keyboard('{Escape}{Control>}a{/Control}{Backspace}@');

    expect(await screen.findByRole('option', { name: /Mira Lind/u })).toBeTruthy();
  });

  it('keeps no other button waiting while its people load', async () => {
    const people = Promise.withResolvers<Response>();
    const thread = toThread({ id: 58 });
    const requests: string[] = [];

    server.use(
      http.get(PEOPLE_PATH, async () => {
        requests.push('people');

        return people.promise;
      }),
      http.patch(`${THREADS_PATH}/:id`, () => {
        requests.push('status');

        return HttpResponse.json({ thread: { ...thread, status: 'resolved' } });
      }),
    );

    await openBoard([thread]);
    await openThread('Wrong colour');
    await user.click(screen.getByRole('button', { name: 'Resolve' }));

    await waitFor(() => {
      expect(requests).toStrictEqual(['people', 'status']);
    });

    await waitFor(() => {
      const button = screen.getByRole('button', { name: 'Resolve' });

      expect(button.getAttribute('aria-disabled')).not.toBe('true');
    });

    people.resolve(HttpResponse.json({ people: [MIRA] }));
  });

  it('keeps the last list of the people when a new one does not come', async () => {
    const field = await openPeopleList();

    await user.type(field, '@');
    await screen.findByRole('option', { name: /Mira Lind/u });
    server.use(http.get(PEOPLE_PATH, () => HttpResponse.error()));
    await user.keyboard('{Control>}a{/Control}{Backspace}@');

    expect(await screen.findByRole('option', { name: /Mira Lind/u })).toBeTruthy();
  });

  it('says in a browser why no agent is there', async () => {
    await user.type(await openPeopleList(), '@claude');

    expect(await screen.findByText('Agents work only in the Mac app.')).toBeTruthy();
    expect(screen.queryByRole('option')).toBeNull();
  });
});

describe('A comment that the server cannot take', () => {
  it('stays in the field when it is too long, with the reason', async () => {
    const replies = takeReplies(toThread({ id: 54 }));

    await openBoard([toThread({ id: 54 })]);

    const field = await openThread('Wrong colour');
    const text = 'a'.repeat(MAX_TEXT_LENGTH + 1);

    await user.click(field);
    await user.paste(text);

    const problem = await screen.findByText(/^A comment has room for/u);

    expect(problem.role).toBe('alert');

    await user.keyboard('{Enter}');

    expect(field.textContent).toBe(text);
    expect(replies).toHaveLength(0);

    await user.keyboard('{Control>}a{/Control}{Backspace}Shorter{Enter}');

    await waitFor(() => {
      expect(replies).toHaveLength(1);
    });
  });

  it('names the problem when a person left the project', async () => {
    server.use(
      http.post(REPLIES_PATH, () =>
        HttpResponse.json({ error: 'UNKNOWN_PERSON' }, { status: 422 }),
      ),
    );

    await user.type(await openPeopleList(), 'Look{Enter}');

    expect(
      await screen.findByText(/^Somebody in this comment is not in the project/u),
    ).toBeTruthy();
  });
});

describe('A thread that mentions the person', () => {
  it('has a mark until the person looks at it', async () => {
    const readPaths: string[] = [];

    server.use(
      http.post(`${THREADS_PATH}/:id/read`, ({ params }) => {
        readPaths.push(String(params['id']));

        return new HttpResponse(null, { status: 204 });
      }),
    );

    await openBoard([toMentionOfAlice(MENTION_ID)]);
    await sendToBoard({ isUnread: true, thread: toMentionOfAlice(MENTION_ID), type: 'thread' });

    expect(await screen.findByRole('button', { name: 'Comments, 1 open, 1 for you' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /^Comment by.*Mentions you$/u })).toBeTruthy();

    await openThread('you wrote this one');

    await waitFor(() => {
      expect(readPaths).toStrictEqual([String(MENTION_ID)]);
    });

    // The server tells all pages of the person.
    await sendToBoard({ thread: toMentionOfAlice(MENTION_ID), type: 'thread' });

    expect(
      await screen.findByRole('button', { hidden: true, name: 'Comments, 1 open' }),
    ).toBeTruthy();
  });

  it('tells the server again after a lost connection when the first message did not arrive', async () => {
    const thread = toMentionOfAlice(MENTION_ID);
    let readCount = 0;

    const refuseRead = http.post(`${THREADS_PATH}/:id/read`, () => {
      readCount += 1;

      return HttpResponse.error();
    });

    server.use(refuseRead);

    await openBoard([thread]);
    await sendToBoard({ isUnread: true, thread, type: 'thread' });
    await openThread('you wrote this one');

    await waitFor(() => {
      expect(readCount).toBe(1);
    });

    await closeRoom();

    expect(readCount).toBe(1);

    server.resetHandlers();
    server.use(refuseRead);
    await openRoom([thread]);

    await waitFor(() => {
      expect(readCount).toBe(2);
    });
  });

  it('has one mark at the end of its text in the name of its pin', async () => {
    const threads = [
      'Too low',
      'Only that text.',
      'Is it final?',
      'Not yet…',
      'He said “stop!”',
      'これは低いです。',
      'هل هذا نهائي؟',
    ].map((text, index) => {
      const id = FIRST_PIN_ID + index;

      return toThread({ comments: [toComment({ id, text })], id });
    });

    await openBoard(threads);

    await sendToBoard({
      next: null,
      threads,
      type: 'threads',
      unreadThreadIds: threads.map(({ id }) => id),
    });

    const pins = await screen.findAllByRole('button', { name: /^Comment by.*Mentions you$/u });

    expect(pins.map((pin) => pin.getAttribute('aria-label'))).toStrictEqual([
      'Comment by Bob Brown: Too low. Mentions you',
      'Comment by Bob Brown: Only that text. Mentions you',
      'Comment by Bob Brown: Is it final? Mentions you',
      'Comment by Bob Brown: Not yet… Mentions you',
      'Comment by Bob Brown: He said “stop!” Mentions you',
      'Comment by Bob Brown: これは低いです。 Mentions you',
      'Comment by Bob Brown: هل هذا نهائي؟ Mentions you',
    ]);
  });

  it('stands in the list of the mentions, and the others do not', async () => {
    await openBoard([toMentionOfAlice(MENTION_ID), toThread({ id: 57 })]);

    const list = within(await openCommentList());

    await user.click(list.getByRole('combobox', { name: 'Show' }));
    await user.click(await screen.findByRole('option', { name: 'Mentions' }));

    expect(await list.findByRole('button', { name: /you wrote this one/u })).toBeTruthy();
    expect(list.queryByRole('button', { name: /Wrong colour/u })).toBeNull();
  });
});

it('offers nobody on the board of a computer, and says in a browser where the agents are', async () => {
  renderBoard({ boards: [] });
  await loadPages();
  await user.keyboard('c');
  await pressPage('Full');
  await user.type(await findNewCommentField(), 'Look @');

  expect(document.querySelector('[data-slot=command]')).toBeNull();

  await user.keyboard('claude');

  expect(await screen.findByText('Agents work only in the Mac app.')).toBeTruthy();
});
