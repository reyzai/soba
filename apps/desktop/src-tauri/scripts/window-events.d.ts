import type {
  Agent,
  AgentRun,
  AgentStates,
  OpenError,
  RunAction,
  RunAgent,
  RunProject,
  RunThread,
} from '#src/shell.gen.ts';

declare global {
  interface AgentRequest {
    readonly agent: Agent;
    readonly takeAnswer: (hasWorked: boolean) => void;
  }

  interface RunClaimRequest {
    readonly agents: readonly Agent[];
    readonly takeAnswer: (claim: string | null) => void;
    readonly text: string;
  }

  interface RunStartRequest {
    readonly claim: string;
    readonly takeAnswer: (hasStarted: boolean) => void;
    readonly thread: RunThread;
  }

  interface RunChangeRequest {
    readonly action: RunAction;
    readonly runId: string;
    readonly takeAnswer: (hasWorked: boolean) => void;
  }

  // The events that need an answer of the app. The `detail` takes it.
  interface WindowEventMap {
    // The app sends this one, with all runs of this person on this server.
    'agent-runs-change': CustomEvent<readonly AgentRun[]>;
    'change-agent-run': CustomEvent<RunChangeRequest>;
    'change-painter': CustomEvent<boolean>;
    'claim-agent-runs': CustomEvent<RunClaimRequest>;
    'get-agent-runs': CustomEvent<(runs: readonly AgentRun[]) => void>;
    'get-agents': CustomEvent<(states: AgentStates | null) => void>;
    'get-run-agents': CustomEvent<(agents: readonly RunAgent[]) => void>;
    'install-plugin': CustomEvent<AgentRequest>;
    'open-agent-access': CustomEvent<RunProject>;
    'remove-plugin': CustomEvent<AgentRequest>;
    'renew-session': CustomEvent<(answer: OpenError | null) => void>;
    'restart-to-update': CustomEvent<(isRestarting: boolean) => void>;
    'show-server-menu': CustomEvent<{ readonly x: number; readonly y: number }>;
    'sign-out': CustomEvent<(hasEnded: boolean) => void>;
    'start-agent-runs': CustomEvent<RunStartRequest>;
  }
}
