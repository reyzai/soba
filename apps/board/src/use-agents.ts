import type { AgentStates } from '@soba/desktop/shell';

import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import { readAgents } from './agents.ts';

interface Agents {
  readonly refresh: () => Promise<void>;
  // Undefined until the first answer. Null in an app of an earlier version, before the person answered its question.
  readonly states: AgentStates | null | undefined;
}

// The app asks the agents when the pane opens, and each time that the person comes back to the window.
export function useAgents(): Agents {
  const [states, setStates] = useState<AgentStates | null>();

  async function refresh(): Promise<void> {
    setStates(await readAgents());
  }

  const refreshOnReturn = useEffectEvent(() => {
    startTransition(refresh);
  });

  useEffect(() => {
    function onFocus(): void {
      refreshOnReturn();
    }

    onFocus();
    globalThis.addEventListener('focus', onFocus);

    return (): void => {
      globalThis.removeEventListener('focus', onFocus);
    };
  }, []);

  return { refresh, states };
}
