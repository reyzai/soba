import type { Agent, AgentStates, OpenError } from '#src/shell.gen.ts';

declare global {
  interface AgentRequest {
    readonly agent: Agent;
    readonly takeAnswer: (hasWorked: boolean) => void;
  }

  // The events that need an answer of the app. The `detail` takes it.
  interface WindowEventMap {
    'get-agents': CustomEvent<(states: AgentStates | null) => void>;
    'install-plugin': CustomEvent<AgentRequest>;
    'remove-plugin': CustomEvent<AgentRequest>;
    'renew-session': CustomEvent<(answer: OpenError | null) => void>;
    'restart-to-update': CustomEvent<(isRestarting: boolean) => void>;
    'show-server-menu': CustomEvent<{ readonly x: number; readonly y: number }>;
    'sign-out': CustomEvent<(hasEnded: boolean) => void>;
  }
}
