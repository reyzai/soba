import type { AgentStates, OpenError } from '@soba/desktop/shell';

import { addSymbols } from '@soba/desktop/scripts/add-symbols';
import { askToLeave } from '@soba/desktop/scripts/ask-to-leave';
import { describeTitleBar } from '@soba/desktop/scripts/describe-title-bar';
import { forwardAgents } from '@soba/desktop/scripts/forward-agents';
import { forwardAppearance } from '@soba/desktop/scripts/forward-appearance';
import { forwardRestart } from '@soba/desktop/scripts/forward-restart';
import { forwardSession } from '@soba/desktop/scripts/forward-session';
import { writeReadyVersion } from '@soba/desktop/scripts/write-ready-version';
import { act } from '@testing-library/react';
import { onTestFinished } from 'vitest';

type AppCall =
  | { readonly appearance: unknown; readonly command: 'set_appearance' }
  | { readonly agent: unknown; readonly command: 'install_plugin' | 'remove_plugin' }
  | { readonly command: 'draw_symbol'; readonly name: string }
  | { readonly command: 'renew_session' | 'restart_to_update' | 'sign_out' };

// How the app ends a call.
interface AppAnswer<Answer> {
  readonly onAnswer: (answer: Answer) => void;
  readonly onFail: () => void;
}

export const SERVER_COMMAND = `/bin/sh -c 'cd / && exec npx -y @reyzai/soba@0.1.0 mcp --cwd "$OLDPWD"'`;

let agents: AgentStates | null = null;
let calls: AppCall[] = [];
let pluginChange: AppAnswer<boolean> | null = null;
let signIn: AppAnswer<OpenError | null> | null = null;
let signOut: AppAnswer<boolean> | null = null;
let restart: AppAnswer<boolean> | null = null;

// These are the scripts of the app itself, so an event with another name on one side reaches nobody here.
forwardSession(
  (onAnswer, onFail) => {
    calls.push({ command: 'renew_session' });

    // The app cancels the sign-in before.
    signIn?.onAnswer({ kind: 'signedOut' });
    signIn = { onAnswer, onFail };
  },
  (onAnswer, onFail) => {
    calls.push({ command: 'sign_out' });
    signOut = { onAnswer, onFail };
  },
);

forwardRestart((onAnswer, onFail) => {
  calls.push({ command: 'restart_to_update' });
  restart = { onAnswer, onFail };
});

forwardAppearance((appearance) => {
  calls.push({ appearance, command: 'set_appearance' });
});

forwardAgents(
  (onAnswer) => {
    onAnswer(agents);
  },
  (agent, onAnswer, onFail) => {
    calls.push({ agent, command: 'install_plugin' });
    pluginChange = { onAnswer, onFail };
  },
  (agent, onAnswer, onFail) => {
    calls.push({ agent, command: 'remove_plugin' });
    pluginChange = { onAnswer, onFail };
  },
);

addSymbols(':root{}', (name) => {
  calls.push({ command: 'draw_symbol', name });
});

// Runs the board in a window of the Mac app until the end of the test. It keeps the calls of the board.
export function watchApp(): readonly AppCall[] {
  const { dataset } = document.documentElement;

  calls = [];
  describeTitleBar();
  dataset['agentServerCommand'] = SERVER_COMMAND;

  onTestFinished(() => {
    delete dataset['agentServerCommand'];
    delete dataset['appAppearance'];
    delete dataset['desktopApp'];
    writeReadyVersion(null);
  });

  return calls;
}

// What the app tells about the agents from now on. Null is for a board that may not see them.
export function setAgents(states: AgentStates | null): void {
  agents = states;
}

// The app ends the last change of a plugin.
export function answerPluginChange(hasWorked: boolean): void {
  act(() => {
    pluginChange?.onAnswer(hasWorked);
  });
}

// The last change of a plugin does not reach the app.
export function failPluginChange(): void {
  act(() => {
    pluginChange?.onFail();
  });
}

// The app answers the last request for a sign-in.
export function answerSignIn(answer: OpenError | null): void {
  act(() => {
    signIn?.onAnswer(answer);
    signIn = null;
  });
}

// The last request for a sign-in does not reach the app.
export function failSignIn(): void {
  act(() => {
    signIn?.onFail();
    signIn = null;
  });
}

// The app answers the last request for a sign-out.
export function answerSignOut(hasEnded: boolean): void {
  act(() => {
    signOut?.onAnswer(hasEnded);
  });
}

// The last request for a sign-out does not reach the app.
export function failSignOut(): void {
  act(() => {
    signOut?.onFail();
  });
}

// The app checked an update, or it has none any more.
export async function setReadyVersion(version: string | null): Promise<void> {
  await act(async () => {
    writeReadyVersion(version);
    await Promise.resolve();
  });
}

// The app goes on after the last request for a restart.
export function refuseRestart(): void {
  act(() => {
    restart?.onAnswer(false);
  });
}

// The last request for a restart does not reach the app.
export function failRestart(): void {
  act(() => {
    restart?.onFail();
  });
}

// The app asks the board before a restart, and gets `true` when no text is lost.
export function askToRestart(): boolean {
  return askToLeave();
}
