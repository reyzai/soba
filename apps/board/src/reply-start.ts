import type { AgentRun } from './agent-runs.ts';
import type { BoardThread } from './board-thread.ts';
import type { CommentText } from './mention.ts';

import { NO_TEXT } from './mention.ts';

interface ReplyStart {
  readonly firstText: CommentText;
  readonly placeholder: string | undefined;
}

const EMPTY: ReplyStart = { firstText: NO_TEXT, placeholder: undefined };

// Only a mention starts an agent. After a question of my agent the mention stands in the field already, and after an
// answer the empty field says how to go on.
export function findReplyStart(
  { comments }: BoardThread,
  runs: readonly AgentRun[],
  myId: string | undefined,
): ReplyStart {
  const author = comments.at(-1)?.author;

  if (author?.kind !== 'person' || author.id !== myId || author.agentName === undefined) {
    return EMPTY;
  }

  const name = author.agentName;

  return runs.some(({ status }) => status === 'asking')
    ? {
        firstText: { mentions: [{ kind: 'agent', name, start: 0 }], text: `@${name} ` },
        placeholder: undefined,
      }
    : { firstText: NO_TEXT, placeholder: `Type @${name} to go on with it` };
}
