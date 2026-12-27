import type { JSX } from 'react';

import type { StartState } from './shell.gen.ts';

import { AppIcon } from './app-icon.tsx';
import { Notice } from './notice.tsx';
import { OpenErrorNotice } from './open-error-notice.tsx';
import { PushButton } from './push-button.tsx';
import { ServerList } from './server-list.tsx';
import { useOpening } from './use-opening.ts';

interface StartPageProps {
  readonly start: StartState;
}

export function StartPage({ start }: StartPageProps): JSX.Element {
  const { cancel, leave, open, opening, startSignIn } = useOpening(start);

  return (
    <main
      className="flex h-svh flex-col items-center justify-center overflow-clip px-10 py-13"
      data-tauri-drag-region="deep"
    >
      <title>{start.appName}</title>
      <AppIcon />

      <div className="mt-5 flex min-h-0 w-full flex-col items-center">
        {opening.kind === 'servers' && (
          <>
            <h1 className="text-2xl font-semibold">{start.appName}</h1>
            <p className="mt-1 mb-7 text-body text-text-quiet">Every page, in every state.</p>
            <ServerList rowHeight={start.rowHeight} servers={start.servers} onPick={open} />
          </>
        )}

        {opening.kind === 'opening' && (
          <output className="mt-1 text-body text-text-quiet motion-safe:animate-appear-late">
            {`Opening ${opening.server.name}`}
          </output>
        )}

        {opening.kind === 'signingIn' && (
          <Notice
            text="Sign in there with your work account. Then the board opens."
            title="Continue in your browser"
          >
            <PushButton onPress={cancel}>Cancel</PushButton>
          </Notice>
        )}

        {opening.kind === 'failed' && (
          <OpenErrorNotice
            error={opening.error}
            server={opening.server}
            onAction={(action) => {
              if (action === 'signIn') {
                startSignIn(opening.server);
              } else {
                open(opening.server, action === 'openFirstBoard' ? 'first' : 'last');
              }
            }}
            onLeave={leave}
          />
        )}
      </div>
    </main>
  );
}
