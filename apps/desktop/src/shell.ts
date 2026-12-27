import { invoke } from '@tauri-apps/api/core';

import type { BoardChoice, OpenError, Server, ServerStatus, StartState } from './shell.gen.ts';

export async function readStart(): Promise<StartState> {
  return invoke<StartState>('get_start');
}

export async function checkServer({ address }: Server): Promise<ServerStatus> {
  return invoke<ServerStatus>('check_server', { address });
}

// Loads a board in place of this page, or answers why it cannot.
export async function openBoard(
  { address }: Server,
  board: BoardChoice,
): Promise<OpenError | null> {
  return invoke<OpenError | null>('open_board', { address, board });
}

// Waits for the sign-in in the default browser, and answers why the person is still signed out.
export async function signIn({ address }: Server): Promise<OpenError | null> {
  return invoke<OpenError | null>('sign_in', { address });
}

export async function cancelSignIn(): Promise<void> {
  await invoke('cancel_sign_in');
}
