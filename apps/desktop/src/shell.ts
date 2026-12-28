import { invoke } from '@tauri-apps/api/core';

import type {
  AddressCheck,
  BoardChoice,
  OpenError,
  Server,
  ServerStatus,
  StartState,
} from './shell.gen.ts';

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

// Looks for a server at the address that the person wrote. It adds nothing.
export async function checkAddress(address: string): Promise<AddressCheck> {
  return invoke<AddressCheck>('check_address', { address });
}

// Answers with `false` when the app cannot save the server.
export async function addServer(address: string): Promise<boolean> {
  return invoke<boolean>('add_server', { address });
}

// Gives a server another name on this Mac. With an empty one, it has the name of its team again. Answers with
// `false` when the app cannot save the name.
export async function renameServer({ address }: Server, name: string): Promise<boolean> {
  return invoke<boolean>('rename_server', { address, name });
}

export async function moveServer({ address }: Server, place: number): Promise<void> {
  await invoke('move_server', { address, place });
}

// Puts the web address of the server on the clipboard. It holds no secret, and gives no right.
export async function copyInvitationLink({ address }: Server): Promise<void> {
  await invoke('copy_invitation_link', { address });
}

// Answers with `false` when the server is still in the list.
export async function removeServer({ address }: Server): Promise<boolean> {
  return invoke<boolean>('remove_server', { address });
}
