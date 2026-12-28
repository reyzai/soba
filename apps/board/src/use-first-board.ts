import { useEffect, useEffectEvent } from 'react';

import type { Project, ProjectsContextValue } from './projects-context.ts';

const ASK_EVERY_MS = 5000;

// Asks the server again and again until the project of the ID has a board, while it can. Nothing on the server tells the page.
export function useFirstBoard(
  id: string | null,
  canAsk: boolean,
  { projects, refresh }: Pick<ProjectsContextValue, 'projects' | 'refresh'>,
): Project | undefined {
  const project = projects.find((one) => id !== null && one.id === id && one.publishedAt !== null);
  const isWaiting = canAsk && id !== null && project === undefined;
  const ask = useEffectEvent(refresh);

  useEffect(() => {
    if (!isWaiting) {
      return undefined;
    }

    function onReturn(): void {
      ask();
    }

    const timer = setInterval(onReturn, ASK_EVERY_MS);

    // The person comes back from the terminal, and the timer of a covered window can be slow.
    globalThis.addEventListener('focus', onReturn);

    return (): void => {
      clearInterval(timer);
      globalThis.removeEventListener('focus', onReturn);
    };
  }, [isWaiting]);

  return project;
}
