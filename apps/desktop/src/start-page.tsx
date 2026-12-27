import type { JSX } from 'react';

import type { StartState } from './shell.gen.ts';

import { AddServer } from './add-server.tsx';
import { AppIcon } from './app-icon.tsx';
import { Notice } from './notice.tsx';
import { OpenErrorNotice } from './open-error-notice.tsx';
import { PushButton } from './push-button.tsx';
import { RenameServer } from './rename-server.tsx';
import { ServerList } from './server-list.tsx';
import { useServers } from './use-servers.ts';
import { useStartView } from './use-start-view.ts';

interface StartPageProps {
  readonly start: StartState;
}

export function StartPage({ start }: StartPageProps): JSX.Element {
  const { move, readServers, remove, rename, servers } = useServers(start.servers);

  const { add, cancelSignIn, open, show, startSignIn, view } = useStartView(start, readServers);

  const hasTeamServer = servers.some(({ startCommand }) => startCommand === null);

  function showServers(): void {
    show({ kind: 'servers' });
  }

  return (
    <main
      className="flex h-svh flex-col items-center justify-center overflow-clip px-10 py-13"
      data-tauri-drag-region="deep"
    >
      <title>{start.appName}</title>
      <AppIcon />

      <div className="mt-5 flex min-h-0 w-full flex-col items-center">
        {view.kind === 'servers' && (
          <>
            <h1 className="text-2xl font-semibold">{start.appName}</h1>

            <p className="mt-1 mb-7 text-body text-text-quiet">
              {hasTeamServer
                ? 'Every page, in every state.'
                : 'Add the server of your team, or open a board on this Mac.'}
            </p>

            <ServerList
              rowHeight={start.rowHeight}
              servers={servers}
              onAdd={() => {
                show({ kind: 'adding', notSoba: null });
              }}
              onMove={move}
              onOpen={open}
              onRemove={(server) => {
                show({ kind: 'removing', server });
              }}
              onRename={(server) => {
                show({ kind: 'renaming', server });
              }}
            />
          </>
        )}

        {view.kind === 'adding' && (
          <AddServer
            notSoba={view.notSoba}
            servers={servers}
            onAdd={add}
            onCancel={showServers}
            onOpen={open}
          />
        )}

        {view.kind === 'renaming' && (
          <RenameServer
            server={view.server}
            onCancel={showServers}
            onRename={(name) => {
              rename(view.server, name);
              showServers();
            }}
          />
        )}

        {view.kind === 'removing' && (
          <Notice
            text="You sign in again when you add it later. The boards and comments stay on the server."
            title={`Remove ${view.server.name} from this Mac?`}
          >
            <PushButton
              isDestructive
              onPress={() => {
                remove(view.server);
                showServers();
              }}
            >
              Remove
            </PushButton>

            <PushButton onPress={showServers}>Cancel</PushButton>
          </Notice>
        )}

        {view.kind === 'opening' && (
          <output className="mt-1 text-center text-body wrap-anywhere text-text-quiet motion-safe:animate-appear-late">
            {`Opening ${view.server.name}`}
          </output>
        )}

        {view.kind === 'signingIn' && (
          <Notice
            text="Sign in there with your work account. Then the board opens."
            title="Continue in your browser"
          >
            <PushButton onPress={cancelSignIn}>Cancel</PushButton>
          </Notice>
        )}

        {view.kind === 'failed' && (
          <OpenErrorNotice
            error={view.error}
            server={view.server}
            onAction={(action) => {
              if (action === 'signIn') {
                startSignIn(view.server);
              } else if (action === 'remove') {
                show({ kind: 'removing', server: view.server });
              } else {
                open(view.server, action === 'openFirstBoard' ? 'first' : 'last');
              }
            }}
            onLeave={showServers}
          />
        )}
      </div>
    </main>
  );
}
