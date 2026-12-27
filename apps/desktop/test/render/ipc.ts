import type { InvokeArgs } from '@tauri-apps/api/core';

import { mockIPC } from '@tauri-apps/api/mocks';
import { vi } from 'vitest';

import type { OpenError, ServerStatus } from '#src/shell.gen.ts';

export interface Invocation {
  readonly args: unknown;
  readonly command: string;
}

type Answer = Promise<OpenError> | ServerStatus | OpenError | null;

// What each command answers, from what the page sent with it. Every other command answers nothing.
interface Answers {
  readonly [command: string]: ((args?: InvokeArgs) => Answer) | undefined;
  readonly check_server?: (args?: InvokeArgs) => ServerStatus;
  readonly open_board?: () => OpenError | null;
  readonly sign_in?: () => Promise<OpenError> | null;
}

// Installs the app behind the IPC mock. It records each command that the page invokes, in order.
export function installShell(answers: Answers = {}): readonly Invocation[] {
  const invocations: Invocation[] = [];

  mockIPC(async (command, args) => {
    invocations.push({ args, command });

    return answers[command]?.(args) ?? null;
  });

  return invocations;
}

// Takes the network away, as the web view tells its page. happy-dom's page is always online.
export function goOffline(): void {
  vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
}
