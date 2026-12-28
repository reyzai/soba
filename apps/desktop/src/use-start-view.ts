import { startTransition, useEffect, useEffectEvent, useState } from 'react';

import type { ServerError } from './describe-open-error.ts';
import type { BoardChoice, OpenError, Server, StartState } from './shell.gen.ts';

import { addServer, cancelSignIn, openBoard, signIn } from './shell.ts';

/** The web view reports no failed load. A board that loads replaces this page long before. */
const LOAD_LIMIT_MS = 20_000;

/** Who wrote the address of a new server: the person, a link, or the person before a sign-in to another website. */
export type AddressSource = 'invitation' | 'notSoba' | 'person';

/** What the page shows: the servers, the form of a new one, or one server and what happens with it. */
type StartView =
  | { readonly error: ServerError; readonly kind: 'failed'; readonly server: Server }
  | { readonly host: string; readonly kind: 'adding'; readonly source: AddressSource }
  | {
      readonly kind: 'opening' | 'removing' | 'renaming' | 'signingIn';
      readonly server: Server;
    }
  | { readonly kind: 'servers' };

export const EMPTY_FORM: StartView = { host: '', kind: 'adding', source: 'person' };

interface StartViewState {
  /** Answers with `false` when the app cannot save the server. */
  readonly add: (address: string) => Promise<boolean>;
  readonly cancelSignIn: () => void;
  readonly open: (server: Server, board?: BoardChoice) => void;
  readonly show: (view: StartView) => void;
  readonly startSignIn: (server: Server) => void;
  readonly view: StartView;
}

function readFailed(server: Server, error: OpenError): StartView {
  return error.kind === 'notSoba'
    ? { host: new URL(server.address).host, kind: 'adding', source: 'notSoba' }
    : { error, kind: 'failed', server };
}

function readView({ address, error, invitation, isAdding, servers }: StartState): StartView {
  if (isAdding) {
    return EMPTY_FORM;
  }

  if (invitation !== null) {
    return { host: new URL(invitation).host, kind: 'adding', source: 'invitation' };
  }

  const server = servers.find((known) => known.address === address);

  if (server === undefined) {
    return { kind: 'servers' };
  }

  return error === null ? { kind: 'opening', server } : readFailed(server, error);
}

export function useStartView(
  start: StartState,
  readServers: () => Promise<readonly Server[]>,
): StartViewState {
  const [view, setView] = useState(() => readView(start));

  async function load(server: Server, board: BoardChoice): Promise<void> {
    const error = await openBoard(server, board);

    if (error !== null) {
      setView(readFailed(server, error));

      return;
    }

    setTimeout(() => {
      setView({ error: { kind: 'unreachable' }, kind: 'failed', server });
    }, LOAD_LIMIT_MS);
  }

  function open(server: Server, board: BoardChoice = 'last'): void {
    setView({ kind: 'opening', server });
    startTransition(async () => load(server, board));
  }

  function startSignIn(server: Server): void {
    setView({ kind: 'signingIn', server });

    startTransition(async () => {
      const error = await signIn(server);
      const current = await readServers();

      if (error === null) {
        // The first sign-in brings the name that the team gave the server.
        open(current.find(({ address }) => address === server.address) ?? server);
      } else {
        setView(readFailed(server, error));
      }
    });
  }

  const loadFirst = useEffectEvent(() => {
    if (view.kind === 'opening') {
      startTransition(async () => load(view.server, 'last'));
    }
  });

  // The person comes back from the terminal, or the network comes back.
  const openAgain = useEffectEvent(() => {
    if (view.kind === 'failed' && view.error.kind === 'unreachable') {
      open(view.server);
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
    add: async (address) => {
      const isAdded = await addServer(address);

      if (!isAdded) {
        return false;
      }

      const current = await readServers();
      const added = current.find((server) => server.address === address);

      if (added !== undefined) {
        startSignIn(added);
      }

      return true;
    },
    cancelSignIn: () => {
      startTransition(cancelSignIn);
    },
    open,
    show: setView,
    startSignIn,
    view,
  };
}
