import type { RunProject, RunThread } from '@soba/desktop/shell';

import type { Thread } from '#server/thread.ts';

import type { BoardThread } from './board-thread.ts';

import { readAuthorName, toBoardThread } from './board-thread.ts';
import { LOCAL_BOARD } from './local-board.ts';

// The words that help an agent to find the page and the element in the code.
function describePlace({ anchor, place }: BoardThread): string {
  const { screen, state, view = null } = place ?? {};

  return [
    ...(screen === undefined ? [] : [`Page: ${screen}`, `State: ${state}`]),
    ...(view === null
      ? []
      : [`Language: ${view.locale}`, `Theme: ${view.theme}`, `Size: ${view.viewport.name}`]),
    ...(anchor?.element ? [`Element: ${anchor.element.selector}`] : []),
  ].join('\n');
}

interface RunThreadSource {
  readonly board: string | undefined;
  readonly project: RunProject;
  // The comment that the person sent.
  readonly sentId: number;
}

// The thread as the app gives it to an agent. It ends with the comment of the person, because a comment that somebody
// else wrote at the same moment is no request of theirs.
export function toRunThread(
  thread: Thread,
  { board = LOCAL_BOARD, project, sentId }: RunThreadSource,
): RunThread {
  return {
    board,
    comments: thread.comments.flatMap(({ author, id, text }) =>
      id > sentId
        ? []
        : [
            {
              author: readAuthorName(author),
              isAgent: author.kind === 'ci' || author.isAgent,
              text,
            },
          ],
    ),
    place: describePlace(toBoardThread(thread)),
    project,
    threadId: thread.id,
  };
}
