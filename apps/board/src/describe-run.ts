import type { AgentRun } from './agent-runs.ts';
import type { RunAction } from './run-control.ts';

interface RunButton {
  readonly action: RunAction;
  readonly label: string;
}

export interface RunNote {
  readonly button: RunButton | null;
  readonly detail: string | null;
  // It goes on after the name of the agent.
  readonly title: string;
}

type RunStatus = AgentRun['status'];

const STOP: RunButton = { action: 'stop', label: 'Stop' };
const CONTINUE: RunButton = { action: 'continue', label: 'Continue' };
const TRY_AGAIN: RunButton = { action: 'start', label: 'Try Again' };

const FAULT_NOTES = {
  error: { button: TRY_AGAIN, detail: 'It ended with an error.', title: 'did not finish' },
  limit: { button: TRY_AGAIN, detail: 'Try again later.', title: 'reached its limit' },
  noBranch: {
    button: TRY_AGAIN,
    detail: 'No folder on this Mac has the branch of this board.',
    title: 'did not start',
  },
  noFolder: {
    button: { action: 'start', label: 'Choose Folder…' },
    detail: 'Soba does not know where the code is.',
    title: 'did not start',
  },
  notAllowed: {
    button: { action: 'start', label: 'Allow…' },
    detail: 'You did not allow agents in this project.',
    title: 'did not start',
  },
  signedOut: {
    button: TRY_AGAIN,
    detail: 'Sign in to it in Terminal first.',
    title: 'is signed out',
  },
} as const satisfies Record<NonNullable<AgentRun['fault']>, RunNote>;

const MY_NOTES = {
  asking: { button: null, detail: null, title: 'waits for your reply' },
  busy: {
    button: { action: 'start', label: 'Start Now' },
    detail: 'It works in the same folder now.',
    title: 'waits for your open session',
  },
  failed: FAULT_NOTES.error,
  interrupted: {
    button: CONTINUE,
    detail: 'Soba closed during the work. The changes so far are in your folder.',
    title: 'did not finish',
  },
  limited: {
    button: { action: 'openAccess', label: 'Change…' },
    detail: 'Off for agents in this project.',
    title: 'had no internet',
  },
  queued: {
    button: { action: 'stop', label: 'Cancel' },
    detail: 'Another agent works in the same folder.',
    title: 'is next',
  },
  starting: { button: STOP, detail: null, title: 'starts' },
  stopped: {
    button: CONTINUE,
    detail: 'The changes so far are in your folder.',
    title: 'was stopped',
  },
  working: { button: STOP, detail: null, title: 'works on this' },
} as const satisfies Record<RunStatus, RunNote>;

const TIME = new Intl.DateTimeFormat(undefined, { hour: '2-digit', minute: '2-digit' });

// What the author of the comment sees of a run.
export function describeMyRun({
  agentName,
  branch,
  fault,
  missing,
  status,
  step,
  until,
}: AgentRun): RunNote {
  const note: RunNote = fault === undefined ? MY_NOTES[status] : FAULT_NOTES[fault];

  const words = missing === 'mcpServers' ? 'could not use your MCP servers' : note.title;

  const reset =
    until === undefined ? undefined : `It can go on at ${TIME.format(new Date(until))}.`;

  const checkout =
    branch === undefined ? undefined : `No folder on this Mac has the branch “${branch}”.`;

  return {
    ...note,
    detail: step ?? reset ?? checkout ?? note.detail,
    title: `${agentName} ${words}`,
  };
}

// What a teammate sees. The room tells only who works, so the end of a run has no words here.
export function describeTeamRun({ agentName, owner, status }: AgentRun): string {
  return status === 'asking'
    ? `${agentName} waits for a reply from ${owner.name}`
    : `${agentName} works on this for ${owner.name}`;
}

export function describeRun(run: AgentRun, myId: string | undefined): string {
  return run.owner.id === myId ? describeMyRun(run).title : describeTeamRun(run);
}
