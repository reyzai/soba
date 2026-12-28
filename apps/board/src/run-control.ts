import type { AgentRun } from './agent-runs.ts';

export type RunAction = 'continue' | 'openAccess' | 'start' | 'stop';

interface RunRequest {
  readonly action: RunAction;
  readonly runId: AgentRun['id'];
}

// The app hears it. It asks the person itself where that is necessary.
export class RunRequestEvent extends Event {
  public static readonly TYPE = 'soba-agent-run';

  public readonly request: RunRequest;

  public constructor(request: RunRequest) {
    super(RunRequestEvent.TYPE);

    this.request = request;
  }
}

export function requestRun(request: RunRequest): void {
  dispatchEvent(new RunRequestEvent(request));
}

const ACCESS_EVENT = 'open-agent-access';

declare global {
  interface WindowEventMap {
    [ACCESS_EVENT]: Event;
  }
}

// The app opens its own sheet. No board sees or changes what stands in it.
export function openAgentAccess(): void {
  dispatchEvent(new Event(ACCESS_EVENT));
}
