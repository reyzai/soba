import type { PageName } from './board-thread.ts';

import { isOnPage } from './board-thread.ts';
import { hasDraft, listDraftNames } from './drafts.ts';
import { NEW_PIN, readOpenComment, toPinName } from './open-comment.ts';
import { readThreads } from './threads.ts';

// Whether the open comment is on the page.
export function hasOpenComment(page: PageName): boolean {
  const { newPin, openPinName } = readOpenComment();
  const thread = [...readThreads().values()].find(({ id }) => toPinName(id) === openPinName);
  const place = thread?.place ?? (openPinName === NEW_PIN ? newPin?.place : undefined);

  return isOnPage(place ?? null, page);
}

// Whether a comment on the page has a text that the server does not have yet.
export function hasUnsentComment(page: PageName): boolean {
  const { newPin } = readOpenComment();

  return (
    (newPin !== null && isOnPage(newPin.place, page)) ||
    [...readThreads().values()].some(
      (thread) => isOnPage(thread.place, page) && hasDraft(listDraftNames(thread)),
    )
  );
}
