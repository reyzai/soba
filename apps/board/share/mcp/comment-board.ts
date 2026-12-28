import type { BoardClient } from '#share/board-client.ts';

// A board that keeps comments: one of the server, or the one of this computer.
export interface CommentBoard {
  // The address of its page.
  readonly address: string;
  readonly client: BoardClient;
  readonly name: string;
  // CI is no person.
  readonly personId: string | undefined;
}
