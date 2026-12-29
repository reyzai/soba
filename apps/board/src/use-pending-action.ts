import { startTransition, useState } from 'react';

type Action = () => Promise<void>;

async function runAction(action: Action, onEnd: () => void): Promise<void> {
  try {
    await action();
  } finally {
    onEnd();
  }
}

// An action that ends with its own answer. `useTransition` of React waits for each other async transition of the page
// too, and a flight of the canvas that something stops never ends.
export function usePendingAction(): readonly [
  isPending: boolean,
  startAction: (action: Action) => void,
] {
  const [isPending, setIsPending] = useState(false);

  function startAction(action: Action): void {
    setIsPending(true);

    startTransition(async () =>
      runAction(action, () => {
        setIsPending(false);
      }),
    );
  }

  return [isPending, startAction];
}
