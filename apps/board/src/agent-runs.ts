import type { BoardThread } from './board-thread.ts';

import { ExternalStore, useExternalStore } from './external-store.ts';

type RunStatus =
  // The agent asked something in its last reply, and its person did not answer.
  | 'asking'
  // An open session of the agent works in the same folder.
  | 'busy'
  | 'failed'
  // Soba closed during the work.
  | 'interrupted'
  // It ended, but a step needed something that is off for the agents in this project.
  | 'limited'
  | 'queued'
  | 'starting'
  | 'stopped'
  | 'working';

type RunFault = 'error' | 'limit' | 'noBranch' | 'noFolder' | 'notAllowed' | 'signedOut';

// The work of one agent for one mention, on the Mac of its person. Nothing on the server stores it.
export interface AgentRun {
  readonly agentName: string;
  // The branch of the board, when no folder has it.
  readonly branch?: string | undefined;
  readonly fault?: RunFault | undefined;
  readonly id: string;
  readonly missing?: 'internet' | 'mcpServers' | undefined;
  readonly owner: { readonly id: string; readonly name: string };
  readonly status: RunStatus;
  // What the agent does now. Only the app of its person knows it.
  readonly step?: string | undefined;
  readonly threadId: number;
  // The end of a limit.
  readonly until?: string | undefined;
}

// The app fills in the runs of this person. The room fills in who works for the others, as long as their Macs are there.
export const agentRuns = new ExternalStore<readonly AgentRun[]>([]);

const QUESTION_END = /\?\s*$/u;

// A question needs no state of its own: the last words of the thread are a question of an agent.
function findQuestion({ comments, id }: BoardThread): AgentRun | undefined {
  const { author, text } = comments.at(-1) ?? {};

  return author?.kind === 'person' &&
    author.agentName !== undefined &&
    QUESTION_END.test(text ?? '')
    ? {
        agentName: author.agentName,
        id: `question-${id}`,
        owner: author,
        status: 'asking',
        threadId: id,
      }
    : undefined;
}

export function useThreadRuns(thread: BoardThread): readonly AgentRun[] {
  const runs = useExternalStore(agentRuns, (state) => state).filter(
    ({ threadId }) => threadId === thread.id,
  );

  const question = findQuestion(thread);

  return runs.length === 0 && question !== undefined && thread.status === 'open'
    ? [question]
    : runs;
}

const AT_WORK = new Set<RunStatus>(['busy', 'queued', 'starting', 'working']);

// The run that a pin and a row of the list show.
export function findRunAtWork(runs: readonly AgentRun[]): AgentRun | undefined {
  return runs.find(({ status }) => AT_WORK.has(status));
}
