import type { BoardClient } from '#share/board-client.ts';

import type { UseStore } from './use-store.ts';

// Takes what the boards of the people told about the pages since the last time. Answers whether there was something.
export async function syncUses(
  server: BoardClient,
  board: string,
  uses: UseStore,
): Promise<boolean> {
  const list = await server.listPageUses(uses.readLastId(board));

  // The board gives them in parts.
  if (list === null || list.uses.length === 0) {
    return false;
  }

  uses.addList(board, list);
  await syncUses(server, board, uses);

  return true;
}
