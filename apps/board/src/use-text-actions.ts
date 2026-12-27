import type { MessageAddress } from '@soba/bridge/message-texts';

import { z } from 'zod';

import { TEXT_EDIT } from '#server/text-edit.ts';

import type { BoardRequest } from './board-requests.ts';
import type { TextChange } from './page-edits.ts';

import { useBoard } from './board-context.ts';
import { sendBoardRequest } from './board-requests.ts';
import { takeTextLock } from './text-lock.ts';

const EDITS_ANSWER = z.object({ edits: z.array(TEXT_EDIT) });

const LOCKED = 'Another person edits this text now. Your text stays here.';
const REMOVED = 'This text is not on the board any more.';

const ERROR_TEXTS = new Map([
  ['BOARD_FULL', 'This board has no room for more texts. Drop some, then try again.'],
  ['INVALID_TEXT', 'Keep each variable of the text.'],
  ['LOCK_LOST', LOCKED],
  ['UNKNOWN_EDIT', REMOVED],
  ['UNKNOWN_TEXT', REMOVED],
]);

// Why the server did not take the change, or nothing.
type Failure = string | null;

interface TextActions {
  readonly dropText: (id: number) => Promise<Failure>;
  readonly publishTexts: (ids: readonly number[]) => Promise<Failure>;
  readonly saveTexts: (message: MessageAddress, changes: readonly TextChange[]) => Promise<Failure>;
}

// The socket brings the new texts to each page, this one too.
export function useTextActions(): TextActions {
  const { name: boardName = '' } = useBoard();

  async function send({ path, ...request }: BoardRequest): Promise<Failure> {
    const outcome = await sendBoardRequest({
      ...request,
      answer: EDITS_ANSWER,
      errorTexts: ERROR_TEXTS,
      path: `/api/boards/${encodeURIComponent(boardName)}/text-edits${path}`,
    });

    return 'error' in outcome ? outcome.error : null;
  }

  return {
    dropText: async (id) => send({ method: 'DELETE', path: `/${id}` }),
    publishTexts: async (ids) => send({ body: { ids }, method: 'POST', path: '/publish' }),
    saveTexts: async ({ catalog, key }, changes) => {
      const lockId = await takeTextLock({ catalog, key });

      if (lockId === null) {
        return LOCKED;
      }

      const texts = changes.map(({ locale, path, to }) => ({ locale, path, text: to }));

      return send({ body: { catalog, key, lockId, texts }, method: 'POST', path: '' });
    },
  };
}
