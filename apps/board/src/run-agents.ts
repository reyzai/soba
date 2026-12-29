import type { RunAgent } from '@soba/desktop/shell';

import { canRunAgents, readRunAgents } from './agent-run-requests.ts';
import { ExternalStore, useExternalStore } from './external-store.ts';

// The agents on this Mac that a mention can start. Null in a browser, in an app of an earlier version, and until the
// app answers.
const runAgents = new ExternalStore<readonly RunAgent[] | null>(null);

// The person can install or update an agent at any time.
export async function loadRunAgents(): Promise<void> {
  if (canRunAgents()) {
    runAgents.update(await readRunAgents());
  }
}

export function useRunAgents(): readonly RunAgent[] | null {
  const agents = useExternalStore(runAgents, (state) => state);

  return canRunAgents() ? agents : null;
}
