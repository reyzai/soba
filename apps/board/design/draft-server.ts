import type { ServerMessage } from '#server/board-messages.ts';
import type { Thread } from '#server/thread.ts';

import { REPLY_DRAFT, THREAD_CHANGE, THREAD_DRAFT } from '#server/thread.ts';

import { DraftAgents } from './draft-agents.ts';
import { BY_ADA, MEMBERS, writeAgent } from './people.ts';
import { writeNow } from './threads.ts';

const COLORS = ['hsl(20 70% 45%)', 'hsl(200 70% 45%)', 'hsl(140 50% 38%)'];

const PEOPLE = MEMBERS.slice(0, COLORS.length).map(({ id, name }, index) => ({
  color: COLORS[index] ?? '',
  id,
  name,
  personId: id,
  place: null,
}));

const COMMENT_ID = /\/threads\/(?<threadId>\d+)(?:\/comments(?:\/(?<commentId>\d+))?)?$/u;

function changeThread(thread: Thread, commentId: string | undefined, body: string): Thread {
  const { comments } = thread;

  // A deletion has no body.
  if (body === '') {
    return { ...thread, comments: comments.filter(({ id }) => id !== Number(commentId)) };
  }

  const change = THREAD_CHANGE.safeParse(JSON.parse(body));

  if (change.success) {
    return { ...thread, ...change.data };
  }

  const { mentions = [], text } = REPLY_DRAFT.parse(JSON.parse(body));

  if (commentId === undefined) {
    return { ...thread, comments: [...comments, writeNow(BY_ADA, text, mentions)] };
  }

  const index = comments.findIndex(({ id }) => id === Number(commentId));
  const edited = comments[index];

  return edited === undefined
    ? thread
    : {
        ...thread,
        comments: comments.with(index, {
          ...edited,
          editedAt: new Date().toISOString(),
          mentions,
          text,
        }),
      };
}

// It stands for the board on the server.
export class DraftServer {
  readonly #sockets = new Set<EventTarget>();
  #threads: readonly Thread[];

  public constructor(threads: readonly Thread[]) {
    this.#threads = threads;
  }

  public join(socket: EventTarget): void {
    this.#sockets.add(socket);

    this.#send({
      id: PEOPLE[0]?.id ?? '',
      participants: PEOPLE,
      textEdits: [],
      textLocks: [],
      type: 'welcome',
      version: null,
    });

    this.#send({ next: null, threads: [...this.#threads], type: 'threads' });
  }

  public answer(path: string, body: string): Response {
    const { commentId, threadId } = COMMENT_ID.exec(path)?.groups ?? {};
    const thread = this.#threads.find(({ id }) => id === Number(threadId));

    const saved =
      thread === undefined
        ? this.#openThread(body)
        : this.#save(changeThread(thread, commentId, body));

    // An edit starts nothing.
    const mentions = body === '' || commentId !== undefined ? [] : saved.comments.at(-1)?.mentions;

    if (THREAD_CHANGE.safeParse(JSON.parse(body || '{}')).data === undefined) {
      for (const { kind, name } of mentions ?? []) {
        if (kind === 'agent') {
          this.agents.addRun(name, saved.id);
        }
      }
    }

    return Response.json({ thread: saved });
  }

  readonly #addAnswer = (threadId: number, agentName: string, text: string): void => {
    const thread = this.#threads.find(({ id }) => id === threadId);

    if (thread !== undefined) {
      const comment = writeNow(writeAgent(agentName), text);

      this.#save({ ...thread, comments: [...thread.comments, comment] });
    }
  };

  // The app of Ada, which runs her agents.
  public readonly agents = new DraftAgents(this.#addAnswer);

  #openThread(body: string): Thread {
    const { anchor, mentions, place, point, text } = THREAD_DRAFT.parse(JSON.parse(body));
    const id = Math.max(0, ...this.#threads.map((thread) => thread.id)) + 1;
    const comments = [writeNow(BY_ADA, text, mentions)];

    return this.#save({ anchor, comments, id, place, point, status: 'open' });
  }

  #save(thread: Thread): Thread {
    this.#threads = [...this.#threads.filter(({ id }) => id !== thread.id), thread];
    this.#send({ thread, type: 'thread' });

    return thread;
  }

  #send(message: ServerMessage): void {
    for (const socket of this.#sockets) {
      socket.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(message) }));
    }
  }
}
