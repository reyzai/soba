import type { Author, Comment, Mention, Thread } from '#server/thread.ts';

import {
  ADA,
  BY_ADA,
  BY_JONAS,
  BY_MIRA,
  BY_MIRA_CODEX,
  BY_NOAH,
  FORMER,
  writeAgent,
} from './people.ts';
import { RUNS_BY_STATE } from './runs.ts';

const MS_PER_MINUTE = 60_000;

export type Named = { readonly agent: string } | { readonly id: string; readonly name: string };

// Finds each name in the text.
function toMentions(text: string, named: readonly Named[]): readonly Mention[] {
  return named.map((one) =>
    'agent' in one
      ? { kind: 'agent', name: one.agent, start: text.indexOf(`@${one.agent}`) }
      : { id: one.id, kind: 'person', name: one.name, start: text.indexOf(`@${one.name}`) },
  );
}

interface Written {
  readonly author: Author;
  readonly minutesAgo: number;
  readonly named?: readonly Named[];
  readonly text: string;
}

let lastCommentId = 0;

function toComment({ minutesAgo, named = [], text, ...written }: Written): Comment {
  lastCommentId += 1;

  return {
    ...written,
    createdAt: new Date(Date.now() - minutesAgo * MS_PER_MINUTE).toISOString(),
    editedAt: null,
    id: lastCommentId,
    mentions: toMentions(text, named),
    text,
  };
}

export const SCREEN = 'Book / Checkout';

interface Placed {
  readonly comments: readonly Written[];
  readonly id: number;
  readonly state: string;
  readonly status?: Thread['status'];
  readonly x: number;
  readonly y: number;
}

function toThread({ comments, id, state, status = 'open', x, y }: Placed): Thread {
  return {
    anchor: null,
    comments: comments.map((comment) => toComment(comment)),
    id,
    place: JSON.stringify({ screen: SCREEN, state, view: null }),
    point: { x, y },
    status,
  };
}

const CLAUDE: Named = { agent: 'Claude Code' };
const CODEX: Named = { agent: 'Codex' };

const TOTAL = {
  comments: [
    { author: BY_MIRA, minutesAgo: 190, text: 'The total moves when the card field opens.' },
  ],
  id: 1,
  state: 'Empty form',
  x: 180,
  y: 120,
} satisfies Placed;

const ASKED = {
  author: BY_ADA,
  minutesAgo: 6,
  named: [CLAUDE],
  text: '@Claude Code keep the total in its place, as on the cabin page.',
} satisfies Written;

function askClaude(...answers: readonly Written[]): readonly Thread[] {
  return [toThread({ ...TOTAL, comments: [...TOTAL.comments, ASKED, ...answers] })];
}

const ANSWER = {
  author: writeAgent('Claude Code'),
  minutesAgo: 1,
  text: 'Done. The total keeps its place when the card field opens. The tests of the page pass.',
} satisfies Written;

const QUESTION = {
  author: writeAgent('Claude Code'),
  minutesAgo: 2,
  text: 'The cabin page has two layouts. Shall I follow the wide one or the narrow one?',
} satisfies Written;

const ASKED_BY_MIRA = {
  ...ASKED,
  author: BY_MIRA,
  named: [CODEX],
  text: '@Codex keep the total in its place, as on the cabin page.',
} satisfies Written;

function askCodex(...answers: readonly Written[]): readonly Thread[] {
  return [toThread({ ...TOTAL, comments: [ASKED_BY_MIRA, ...answers] })];
}

function askAda(state: string): Thread {
  return toThread({
    comments: [
      { author: BY_NOAH, minutesAgo: 44, text: 'Is this the final text of the button?' },
      {
        author: BY_MIRA,
        minutesAgo: 12,
        named: [ADA],
        text: '@Ada Holm you wrote this one. Is “Pay now” right for a free ticket?',
      },
    ],
    id: 2,
    state,
    x: 200,
    y: 300,
  });
}

const FOR_ADA = askAda('Filled in');

const OTHERS: readonly Thread[] = [
  toThread({
    comments: [
      {
        author: BY_NOAH,
        minutesAgo: 25,
        named: [ADA],
        text: '@Ada Holm the red is hard to read here. Can we take the darker one?',
      },
    ],
    id: 3,
    state: 'Card refused',
    x: 60,
    y: 220,
  }),
  toThread({
    comments: [
      { author: BY_NOAH, minutesAgo: 1500, text: 'The spinner stands too low on a phone.' },
      { author: BY_MIRA, minutesAgo: 1480, text: 'Fixed.' },
    ],
    id: 4,
    state: 'Paying',
    status: 'resolved',
    x: 60,
    y: 160,
  }),
];

const PLAIN = [toThread(TOTAL), FOR_ADA, ...OTHERS];

const THREADS_BY_STATE = new Map<string, readonly Thread[]>([
  ['answered', askClaude(ANSWER)],
  [
    'no-internet',
    askClaude({
      ...ANSWER,
      text: 'The total keeps its place now. The tests did not run. They need a package, and I have no internet here.',
    }),
  ],
  [
    'no-mcp',
    askClaude({
      ...ANSWER,
      text: 'The total keeps its place now. I could not close the issue in Linear.',
    }),
  ],
  ['asking', askClaude(QUESTION)],
  ['marks', [toThread(TOTAL), askAda('Empty form'), ...OTHERS]],
  [
    'two-agents',
    [
      toThread({
        ...TOTAL,
        comments: [
          {
            ...ASKED,
            named: [CLAUDE, CODEX],
            text: '@Claude Code keep the total in its place. @Codex read the change after that.',
          },
        ],
      }),
    ],
  ],
  ['working-other', askCodex()],
  ['away-other', askCodex()],
  ['asking-other', askCodex({ ...QUESTION, author: BY_MIRA_CODEX })],
  ['answered-other', askCodex({ ...ANSWER, author: BY_MIRA_CODEX })],
  [
    'work',
    [
      ...askClaude(),
      toThread({
        comments: [{ ...ASKED_BY_MIRA, text: '@Codex align the two buttons.' }],
        id: 5,
        state: 'Filled in',
        x: 240,
        y: 420,
      }),
      FOR_ADA,
      ...OTHERS,
    ],
  ],
  [
    'resolved',
    [
      toThread({
        ...TOTAL,
        comments: [
          ...TOTAL.comments,
          { ...ASKED, minutesAgo: 90 },
          { ...ANSWER, minutesAgo: 80 },
          { author: BY_NOAH, minutesAgo: 20, named: [ADA], text: '@Ada Holm looks right to me.' },
        ],
        status: 'resolved',
      }),
    ],
  ],
  [
    'former',
    [
      toThread({
        ...TOTAL,
        comments: [
          {
            author: BY_MIRA,
            minutesAgo: 150_000,
            named: [FORMER],
            text: '@Jonas Falk which text did legal want under the total?',
          },
          { author: BY_JONAS, minutesAgo: 149_000, text: 'The long one, from the ticket page.' },
        ],
      }),
    ],
  ],
]);

export function listThreads(state: string): readonly Thread[] {
  return THREADS_BY_STATE.get(state) ?? (RUNS_BY_STATE.has(state) ? askClaude() : PLAIN);
}

export function writeNow(author: Author, text: string, mentions: readonly Mention[] = []): Comment {
  return { ...toComment({ author, minutesAgo: 0, text }), mentions };
}
