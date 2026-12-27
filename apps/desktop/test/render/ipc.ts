import type { InvokeArgs } from '@tauri-apps/api/core';

import { mockIPC } from '@tauri-apps/api/mocks';
import { vi } from 'vitest';

import type { AddressCheck, OpenError, ServerStatus, StartState } from '#src/shell.gen.ts';

export interface Invocation {
  readonly args: unknown;
  readonly command: string;
}

type Answer =
  | Promise<OpenError>
  | AddressCheck
  | OpenError
  | Pick<StartState, 'servers'>
  | ServerStatus
  | boolean
  | null;

// What each command answers, from what the page sent with it. Every other command answers nothing.
interface Answers {
  readonly [command: string]: ((args?: InvokeArgs) => Answer) | undefined;
  readonly add_server?: () => boolean;
  readonly check_address?: () => AddressCheck;
  readonly check_server?: (args?: InvokeArgs) => ServerStatus;
  readonly get_start?: () => Pick<StartState, 'servers'>;
  readonly open_board?: () => OpenError | null;
  readonly remove_server?: () => boolean;
  readonly rename_server?: () => boolean;
  readonly sign_in?: () => Promise<OpenError> | OpenError | null;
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
