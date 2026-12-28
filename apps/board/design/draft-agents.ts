import type { AgentRun } from '#src/agent-runs.ts';
import type { RunRequestEvent } from '#src/run-control.ts';

import { agentRuns } from '#src/agent-runs.ts';

import { showSheet } from './native-sheet.ts';
import { ADA } from './people.ts';

const STEP_MS = 2500;

const STEPS = [
  'Reads the thread',
  'Reads checkout-page.tsx',
  'Edits checkout-page.tsx',
  'Runs the tests',
];

// The step at which Codex asks and Udon reaches its limit, each one time.
const TURN = 2;

type AddAnswer = (threadId: number, agentName: string, text: string) => void;

function changeRun(id: string, change: Partial<AgentRun> | null): void {
  agentRuns.update(
    agentRuns.state.flatMap((run) => {
      if (run.id !== id) {
        return [run];
      }

      return change === null ? [] : [{ ...run, ...change }];
    }),
  );
}

// It stands for the Mac app. No agent runs: Claude Code works to its end, Codex asks a question first, and Udon reaches
// its limit first.
export class DraftAgents {
  readonly #addAnswer: AddAnswer;
  #isAllowed = false;
  readonly #turned = new Set<string>();

  public constructor(addAnswer: AddAnswer) {
    this.#addAnswer = addAnswer;
  }

  public addRun(agentName: string, threadId: number): void {
    const id = crypto.randomUUID();

    agentRuns.update([
      ...agentRuns.state,
      { agentName, id, owner: ADA, status: 'queued', threadId },
    ]);

    if (this.#isAllowed) {
      this.#startNext();
    } else {
      this.#isAllowed = true;

      showSheet('sheet-allow', () => {
        this.#startNext();
      });
    }
  }

  public takeRequest({ action, runId }: RunRequestEvent['request']): void {
    const run = agentRuns.state.find(({ id }) => id === runId);

    if (action !== 'stop') {
      this.#start(runId);
    } else if (run?.status === 'queued') {
      changeRun(runId, null);
    } else {
      changeRun(runId, { status: 'stopped', step: undefined });
    }

    this.#startNext();
  }

  // One run at a time works in the folder.
  #startNext(): void {
    const mine = agentRuns.state.filter(({ owner }) => owner.id === ADA.id);
    const next = mine.find(({ status }) => status === 'queued');

    if (
      next !== undefined &&
      mine.every(({ status }) => status !== 'starting' && status !== 'working')
    ) {
      this.#start(next.id);
    }
  }

  #start(id: string): void {
    changeRun(id, { fault: undefined, status: 'starting', step: undefined, until: undefined });
    this.#scheduleStep(id, 0);
  }

  #scheduleStep(id: string, step: number): void {
    setTimeout(() => {
      const run = agentRuns.state.find((one) => one.id === id);

      if (run?.status === 'starting' || run?.status === 'working') {
        this.#takeStep(run, step);
      }
    }, STEP_MS);
  }

  #takeStep({ agentName, id, threadId }: AgentRun, step: number): void {
    const canTurn = step === TURN && !this.#turned.has(agentName);

    if (canTurn && agentName === 'Udon') {
      const until = new Date(Date.now() + STEP_MS).toISOString();

      this.#turned.add(agentName);
      changeRun(id, { fault: 'limit', status: 'failed', step: undefined, until });
    } else if (canTurn && agentName === 'Codex') {
      this.#turned.add(agentName);
      changeRun(id, null);
      this.#addAnswer(threadId, agentName, 'Shall I follow the wide layout or the narrow one?');
    } else if (step < STEPS.length) {
      changeRun(id, { status: 'working', step: STEPS[step] });
      this.#scheduleStep(id, step + 1);

      return;
    } else {
      changeRun(id, null);
      this.#addAnswer(threadId, agentName, 'Done. I changed it, and the tests pass.');
    }

    this.#startNext();
  }
}
