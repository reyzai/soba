import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import type { BoardChoice, OpenError, Server, StartState } from './shell.gen.ts';

import { cancelSignIn, openBoard, signIn } from './shell.ts';

/** The web view reports no failed load. A board that loads replaces this page long before. */
const LOAD_LIMIT_MS = 20_000;

/** What the page shows: the servers, or one server and what happens with it. */
type Opening =
  | { readonly error: OpenError; readonly kind: 'failed'; readonly server: Server }
  | { readonly kind: 'opening' | 'signingIn'; readonly server: Server }
  | { readonly kind: 'servers' };

interface OpeningState {
  readonly cancel: () => void;
  readonly leave: () => void;
  readonly open: (server: Server, board?: BoardChoice) => void;
  readonly opening: Opening;
  readonly startSignIn: (server: Server) => void;
}

function readOpening({ address, error, servers }: StartState): Opening {
  const server = servers.find((known) => known.address === address);

  if (server === undefined) {
    return { kind: 'servers' };
  }

  return error === null ? { kind: 'opening', server } : { error, kind: 'failed', server };
}

export function useOpening(start: StartState): OpeningState {
  const [opening, setOpening] = useState(() => readOpening(start));

  async function load(server: Server, board: BoardChoice): Promise<void> {
    const error = await openBoard(server, board);

    if (error !== null) {
      setOpening({ error, kind: 'failed', server });

      return;
    }

    setTimeout(() => {
      setOpening({ error: { kind: 'unreachable' }, kind: 'failed', server });
    }, LOAD_LIMIT_MS);
  }

  function open(server: Server, board: BoardChoice = 'last'): void {
    setOpening({ kind: 'opening', server });
    startTransition(async () => load(server, board));
  }

  function startSignIn(server: Server): void {
    setOpening({ kind: 'signingIn', server });

    startTransition(async () => {
      const error = await signIn(server);

      if (error === null) {
        open(server);
      } else {
        setOpening({ error, kind: 'failed', server });
      }
    });
  }

  const loadFirst = useEffectEvent(() => {
    if (opening.kind === 'opening') {
      startTransition(async () => load(opening.server, 'last'));
    }
  });

  // The person comes back from the terminal, or the network comes back.
  const openAgain = useEffectEvent(() => {
    if (opening.kind === 'failed' && opening.error.kind === 'unreachable') {
      open(opening.server);
    }
  });

  useEffect(() => {
    const untilUnmount = new AbortController();

    loadFirst();
    globalThis.addEventListener('focus', openAgain, { signal: untilUnmount.signal });
    globalThis.addEventListener('online', openAgain, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, []);

  return {
    cancel: () => {
      startTransition(cancelSignIn);
    },
    leave: () => {
      setOpening({ kind: 'servers' });
    },
    open,
    opening,
    startSignIn,
  };
}
