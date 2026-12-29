import type { AgentRun } from '@soba/desktop/shell';

import { startTransition, useEffect } from 'react';

import type { SharedAgentRun } from '#server/agent-run.ts';

import { MAX_AGENT_RUNS } from '#server/agent-run.ts';

import type { BoardThread } from './board-thread.ts';
import type { ThreadRun } from './describe-run.ts';

import { findAgentName } from './agent-names.ts';
import { canRunAgents, followRuns, readRuns } from './agent-run-requests.ts';
import { describeMyRun, describeQuestion, describeSharedRun, NO_START } from './describe-run.ts';
import { ExternalStore, useExternalStore } from './external-store.ts';
import { LOCAL_BOARD } from './local-board.ts';
import { room, useRoom } from './room.ts';
import { useMyPersonId } from './use-my-person-id.ts';

// The runs of this person on this server, as the app tells them.
const appRuns = new ExternalStore<readonly AgentRun[]>([]);

// The comments whose agents the app did not start.
const missedCommentIds = new ExternalStore<ReadonlySet<number>>(new Set());

export function markMissedStart(commentId: number): void {
  missedCommentIds.update(new Set([...missedCommentIds.state, commentId]));
}

const SHARED_STATUSES: ReadonlyMap<string, SharedAgentRun['status']> = new Map([
  ['busy', 'waits'],
  ['queued', 'waits'],
  ['starting', 'works'],
  ['working', 'works'],
]);

// What the team may know: who works or waits, and at which thread.
function toSharedRuns(runs: readonly AgentRun[]): readonly SharedAgentRun[] {
  return runs
    .flatMap(({ agent, status, threadId }) => {
      const agentName = findAgentName(agent);
      const shared = SHARED_STATUSES.get(status);

      return agentName === undefined || shared === undefined
        ? []
        : [{ agentName, status: shared, threadId }];
    })
    .slice(0, MAX_AGENT_RUNS);
}

// Listens to the app while the board is open, and tells the room.
export function useAppRuns(openBoard: string | undefined): void {
  useEffect(() => {
    if (!canRunAgents()) {
      return undefined;
    }

    const untilUnmount = new AbortController();

    function takeRuns(runs: readonly AgentRun[]): void {
      const boardRuns = runs.filter(({ board }) => board === (openBoard ?? LOCAL_BOARD));

      if (!untilUnmount.signal.aborted) {
        appRuns.update(boardRuns);
        room.sendAgentRuns(toSharedRuns(boardRuns));
      }
    }

    async function takeFirstRuns(): Promise<void> {
      takeRuns(await readRuns());
    }

    followRuns(takeRuns, untilUnmount.signal);
    startTransition(takeFirstRuns);

    return (): void => {
      untilUnmount.abort();
      // Each board counts its threads and comments from one.
      appRuns.update([]);
      missedCommentIds.update(new Set());
    };
  }, [openBoard]);
}

const QUESTION_END = /[?？]\s*$/u;

// A question needs no state of its own: the last words of the thread are a question of an agent.
function findQuestion(
  { comments, status }: BoardThread,
  myId: string | undefined,
): ThreadRun | null {
  const { author, text = '' } = comments.at(-1) ?? {};

  if (
    status === 'resolved' ||
    author?.kind !== 'person' ||
    author.agentName === undefined ||
    !QUESTION_END.test(text)
  ) {
    return null;
  }

  const isMine = author.id === myId && canRunAgents();

  return describeQuestion(author.agentName, isMine ? null : author.name);
}

// The work of all agents at a thread: my own runs from the app, and those of the others from the room.
export function useThreadRuns(thread: BoardThread): readonly ThreadRun[] {
  const { comments, id: threadId } = thread;
  const lastId = comments.at(-1)?.id ?? 0;
  const myId = useMyPersonId();
  const runs = useExternalStore(appRuns, (state) => state);
  const hasMissedStart = useExternalStore(missedCommentIds, (ids) => ids.has(lastId));
  const participants = useRoom((state) => state.participants);
  const myParticipantId = useRoom((state) => state.myId);

  const mine = runs.flatMap((run) => (run.threadId === threadId ? [describeMyRun(run)] : []));

  const shared = participants.flatMap(({ agentRuns = [], id, name }) =>
    id === myParticipantId
      ? []
      : agentRuns.flatMap((run) =>
          run.threadId === threadId ? [describeSharedRun(run, { id, name })] : [],
        ),
  );

  const all = [...(hasMissedStart ? [NO_START] : []), ...mine, ...shared];
  const question = findQuestion(thread, myId);

  return all.length === 0 && question !== null ? [question] : all;
}

export function hasQuestion(runs: readonly ThreadRun[]): boolean {
  return runs.some(({ isMine, isQuestion }) => isMine && isQuestion);
}

// The run that a pin and a row of the list show. My own ones come first.
export function findMarkedRun(runs: readonly ThreadRun[]): ThreadRun | undefined {
  return runs.find(({ isMarked }) => isMarked);
}
