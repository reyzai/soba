import type { AgentRun, RunAction } from '@soba/desktop/shell';

import type { SharedAgentRun } from '#server/agent-run.ts';
import type { ServerParticipant } from '#server/board-messages.ts';

import { toShownText } from '#server/shown-text.ts';

import { findAgentName } from './agent-names.ts';
import { formatDayAndTime } from './format-day-and-time.ts';

interface RunButton {
  // `openAccess` shows the sheet of the app with the switches. The others change the run.
  readonly action: RunAction | 'openAccess';
  readonly label: string;
}

// The work of one agent for one mention, in words.
export interface ThreadRun {
  readonly button: RunButton | null;
  readonly detail: string | null;
  // The ID of the run in the app, for one that has a button.
  readonly id: string;
  readonly icon: 'agent' | 'fault' | 'work';
  // It stands at the pin and in the list too, because the agent works or its person has to do something.
  readonly isMarked: boolean;
  // Whether it is the run of this person, on this Mac.
  readonly isMine: boolean;
  // The agent asked something, and its person did not reply yet.
  readonly isQuestion: boolean;
  readonly title: string;
}

// The title goes on after the name of the agent.
type RunText = Omit<ThreadRun, 'id' | 'isMine' | 'isQuestion'>;

const STOP: RunButton = { action: 'stop', label: 'Stop' };
const CONTINUE: RunButton = { action: 'continue', label: 'Continue' };
const TRY_AGAIN: RunButton = { action: 'start', label: 'Try Again' };
const CHANGE: RunButton = { action: 'openAccess', label: 'Change…' };

const FAULT = { button: TRY_AGAIN, detail: null, icon: 'fault', isMarked: true } as const;
const WAIT = { button: STOP, detail: null, icon: 'agent', isMarked: true } as const;
const WORK = { button: STOP, detail: null, icon: 'work', isMarked: true } as const;

const FAILURE: RunText = { ...FAULT, detail: 'It ended with an error.', title: 'did not finish' };

const FAULT_TEXTS: ReadonlyMap<string, RunText> = new Map([
  ['error', FAILURE],
  ['limit', { ...FAULT, detail: 'Try again later.', title: 'reached its limit' }],
  [
    'noBranch',
    {
      ...FAULT,
      detail: 'No folder on this Mac has the branch of this board.',
      title: 'did not start',
    },
  ],
  [
    'noFolder',
    {
      ...FAULT,
      button: { action: 'start', label: 'Choose Folder…' },
      detail: 'Soba does not know where the code is.',
      title: 'did not start',
    },
  ],
  [
    'notAllowed',
    {
      ...FAULT,
      button: { action: 'start', label: 'Allow…' },
      detail: 'You did not allow agents in this project.',
      title: 'did not start',
    },
  ],
  ['signedOut', { ...FAULT, detail: 'Sign in to it in Terminal first.', title: 'is signed out' }],
]);

const STATUS_TEXTS: ReadonlyMap<string, RunText> = new Map([
  [
    'branchMoved',
    {
      ...FAULT,
      button: { action: 'stop', label: 'OK' },
      detail: 'A branch of this repository changed during its work.',
      title: 'is done',
    },
  ],
  [
    'busy',
    {
      ...WAIT,
      button: { action: 'start', label: 'Start Now' },
      detail: 'It works in the same folder now.',
      title: 'waits for your open session',
    },
  ],
  ['failed', FAILURE],
  [
    'interrupted',
    {
      ...WAIT,
      button: CONTINUE,
      detail: 'Soba closed during the work. The changes so far are in your folder.',
      title: 'did not finish',
    },
  ],
  [
    'limited',
    {
      ...WAIT,
      button: CHANGE,
      detail: 'Off for agents in this project.',
      // Its answer has a mark of its own.
      isMarked: false,
      title: 'had no access',
    },
  ],
  [
    'nestedRepository',
    {
      ...FAULT,
      button: { action: 'stop', label: 'OK' },
      detail:
        'Look at the project before you open it in an editor. The agent left a Git repository there.',
      title: 'needs a look',
    },
  ],
  [
    'queued',
    {
      ...WAIT,
      button: { action: 'stop', label: 'Cancel' },
      detail: 'Another agent works in the same folder.',
      title: 'is next',
    },
  ],
  ['starting', { ...WORK, title: 'starts' }],
  [
    'stopped',
    {
      ...WAIT,
      button: CONTINUE,
      detail: 'The changes so far are in your folder.',
      isMarked: false,
      title: 'was stopped',
    },
  ],
  ['working', { ...WORK, title: 'works on this' }],
]);

// A later app can have a status that this board does not know. No button fits it.
const UNKNOWN: RunText = {
  ...WAIT,
  button: null,
  detail: 'This version of the board does not know its state.',
  title: 'needs a look',
};

const ACCESS_TITLES: ReadonlyMap<string | null, string> = new Map([
  ['internet', 'had no internet'],
  ['mcpServers', 'could not use your MCP servers'],
]);

function findText({ fault, status }: AgentRun): RunText {
  return fault === null
    ? (STATUS_TEXTS.get(status) ?? UNKNOWN)
    : (FAULT_TEXTS.get(fault) ?? FAILURE);
}

// The start of a text, in whole characters.
const SHOWN_START = /^.{0,100}/su;

// An agent or a teammate chooses these names, so none can hide the words around it, turn them or end their quotes.
function toShownName(name: string): string {
  const text = toShownText(name).replaceAll(/[“”]/gu, '"');
  const start = SHOWN_START.exec(text)?.[0] ?? '';

  return start === text ? text : `${start}…`;
}

// A name comes after the words of the board.
function findDetail({ branch, folder, step, until }: AgentRun): string | null {
  if (folder !== null) {
    return `Look at this folder before you open the project in an editor. The agent left a Git repository there: “${toShownName(folder)}”`;
  }

  if (step !== null) {
    return toShownName(step);
  }

  if (until !== null) {
    return `It can go on after ${formatDayAndTime(until)}.`;
  }

  return branch === null ? null : `No folder on this Mac has the branch “${toShownName(branch)}”.`;
}

// What the author of the mention sees.
export function describeMyRun(run: AgentRun): ThreadRun {
  const text = findText(run);
  const title = ACCESS_TITLES.get(run.missing) ?? text.title;

  return {
    ...text,
    detail: findDetail(run) ?? text.detail,
    id: run.id,
    isMine: true,
    isQuestion: false,
    title: `${findAgentName(run.agent) ?? 'Your agent'} ${title}`,
  };
}

// What the team sees. The room tells only that an agent works or waits.
export function describeSharedRun(
  { agentName, status }: SharedAgentRun,
  owner: Pick<ServerParticipant, 'id' | 'name'>,
): ThreadRun {
  return {
    button: null,
    detail: null,
    icon: status === 'works' ? 'work' : 'agent',
    id: `${owner.id}-${agentName}`,
    isMarked: true,
    isMine: false,
    isQuestion: false,
    title:
      status === 'works'
        ? `${agentName} works on this for ${owner.name}`
        : `${agentName} waits to start for ${owner.name}`,
  };
}

// The agent asked something in its answer. Null stands for the person at this Mac.
export function describeQuestion(agentName: string, ownerName: string | null): ThreadRun {
  return {
    button: null,
    detail: null,
    icon: 'agent',
    id: 'question',
    isMarked: false,
    isMine: ownerName === null,
    isQuestion: true,
    title:
      ownerName === null
        ? `${agentName} waits for your reply`
        : `${agentName} waits for a reply from ${ownerName}`,
  };
}

// The comment is on the board, but the app took no claim for it.
export const NO_START: ThreadRun = {
  button: null,
  detail: 'Mention it again to start it.',
  icon: 'fault',
  id: 'no-start',
  isMarked: true,
  isMine: true,
  isQuestion: false,
  title: 'Your agent did not start',
};
