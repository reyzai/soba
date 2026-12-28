// How a board and the Mac app talk about the agents that work for a mention. The app decides and holds everything: the
// folder, the program, the flags, the order and the state. The page only asks, and shows what the app tells it.
//
// One mention:
// 1. The person sends the comment. In the same press, before the first `await`, the page calls `claimRuns` with the
//    text. The app takes the press, keeps the text, and answers with a claim. From here nobody changes the text.
// 2. The page sends the comment to the server, as without an agent, and gets the number of the thread.
// 3. The page calls `startRuns` with the claim and the thread. The app makes one run for each agent of the claim.
//    A claim counts once, for one minute, and only for the page that made it. After a failed send, the next press on
//    Send makes a new claim. When no thread comes, the page does nothing, and the claim ends by itself.
//
// The runs:
// - The app sends its whole list after each change, and `readRuns` asks for it. So a page adds its listener first and
//   then asks, also after a reload. A run goes on while the page reloads and after the board closes.
// - The list has the runs of this person on this server, of all its boards. A run that ends well leaves it, and its
//   answer is a comment of the thread. One that ends with a fault stays until the person tries again or stops it, or
//   until a new mention of the same agent in the thread. A sign-out ends all runs of the server.
// - The list of the board on this Mac has only the runs of the folder that this Mac shows now, because each folder numbers its
//   threads from 1.
// - `hasChanges` comes with the end of the program, so after a stop it can come in a later list. Without it, the page says
//   nothing of changes.
// - `answer` is there only with the fault `answerRefused`. The server will never take it, so the person can copy it.
// - `step` and `folder` can hold the name of a file, so a page sends them to nobody. The team can see who works, and no more.
// - `nestedRepository` is a warning, and it can take the place of each other status of a run that ended. The page names the
//   `folder`, and says to look at it before an editor opens the project. Its button calls `changeRun` with `stop`.
// - The app posts the answer itself with `{ text, requestId, agentName }`, and with a reply no page is necessary.
// - One app has one window for a server. The same thread in a browser, or on another Mac, gets no runs from here, so it
//   can show only what the room tells.
//
// An older app has no `data-agent-runs`, so `canRunAgents` is false. Nothing answers an event then, and the page must
// send none. An older board sends no event, and the app does nothing by itself. A status, a fault or a missing access
// that this board does not know comes from a later app, so the page needs a general text for it.
import type {
  Agent,
  AgentRun,
  RunAction,
  RunAgent,
  RunProject,
  RunThread,
} from '@soba/desktop/shell';

const CHANGE_EVENT = 'agent-runs-change';

interface EventDetails {
  readonly 'claim-agent-runs': {
    readonly agents: readonly Agent[];
    readonly takeAnswer: (claim: string | null) => void;
    readonly text: string;
  };
  readonly 'change-agent-run': {
    readonly action: RunAction;
    readonly runId: string;
    readonly takeAnswer: (hasWorked: boolean) => void;
  };
  readonly 'get-agent-runs': (runs: readonly AgentRun[]) => void;
  readonly 'get-run-agents': (agents: readonly RunAgent[]) => void;
  readonly 'open-agent-access': RunProject;
  readonly 'start-agent-runs': {
    readonly claim: string;
    readonly takeAnswer: (hasStarted: boolean) => void;
    readonly thread: RunThread;
  };
}

declare global {
  interface WindowEventMap {
    [CHANGE_EVENT]: CustomEvent<readonly AgentRun[]>;
  }
}

function send<Name extends keyof EventDetails>(name: Name, detail: EventDetails[Name]): void {
  globalThis.dispatchEvent(new CustomEvent(name, { detail }));
}

// The Mac app sets the mark before the board starts. A browser and an older app have none.
export function canRunAgents(): boolean {
  return document.documentElement.dataset['agentRuns'] !== undefined;
}

// The agents on this Mac that can work, Udon first. An agent that is not here is not in the list, and one that is too old
// needs an update first. That can take a second. The app looks again at most once a second, and gives its last answer in between.
export async function readRunAgents(): Promise<readonly RunAgent[]> {
  const { promise, resolve } = Promise.withResolvers<readonly RunAgent[]>();

  send('get-run-agents', resolve);

  return promise;
}

export async function readRuns(): Promise<readonly AgentRun[]> {
  const { promise, resolve } = Promise.withResolvers<readonly AgentRun[]>();

  send('get-agent-runs', resolve);

  return promise;
}

// Gives each new list of the runs, until the signal.
export function followRuns(
  takeRuns: (runs: readonly AgentRun[]) => void,
  signal: AbortSignal,
): void {
  globalThis.addEventListener(
    CHANGE_EVENT,
    ({ detail }) => {
      takeRuns(detail);
    },
    { signal },
  );
}

// Call it in the press of the person. Null means that no agent starts: the app saw no press, or it knows none of the
// agents. The comment goes to the server all the same.
export async function claimRuns(agents: readonly Agent[], text: string): Promise<string | null> {
  const { promise, resolve } = Promise.withResolvers<string | null>();

  send('claim-agent-runs', { agents, takeAnswer: resolve, text });

  return promise;
}

// It answers as soon as the runs are in the list. The app then asks the person for the folder, when it has none yet.
// The answer is false for a claim that is used, too old or from an earlier page.
export async function startRuns(claim: string, thread: RunThread): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  send('start-agent-runs', { claim, takeAnswer: resolve, thread });

  return promise;
}

// Call it in the press of the person. Only a stop needs no press. The answer is false when the app did nothing, and the
// list says what holds.
export async function changeRun(runId: string, action: RunAction): Promise<boolean> {
  const { promise, resolve } = Promise.withResolvers<boolean>();

  send('change-agent-run', { action, runId, takeAnswer: resolve });

  return promise;
}

// Call it in the press of the person. The app shows a sheet of its own with the switches for the internet and the MCP
// servers. No page can read them or change them, so there is no answer.
export function openAgentAccess(project: RunProject): void {
  send('open-agent-access', project);
}
