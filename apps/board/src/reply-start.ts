import type { BoardThread } from './board-thread.ts';
import type { CommentText } from './mention.ts';

import { canRunAgents } from './agent-run-requests.ts';
import { NO_TEXT, toMentionText } from './mention.ts';

interface ReplyStart {
  readonly firstText: CommentText;
  readonly placeholder: string | undefined;
}

const EMPTY: ReplyStart = { firstText: NO_TEXT, placeholder: undefined };

// Only a mention starts an agent. After a question of my agent the mention stands in the field already, and after an
// answer the empty field says how to go on.
export function findReplyStart(
  { comments }: BoardThread,
  isAsked: boolean,
  myId: string | undefined,
): ReplyStart {
  const author = comments.at(-1)?.author;

  if (
    !canRunAgents() ||
    author?.kind !== 'person' ||
    author.id !== myId ||
    author.agentName === undefined
  ) {
    return EMPTY;
  }

  const name = author.agentName;
  const mention = toMentionText({ name });

  return isAsked
    ? {
        firstText: { mentions: [{ kind: 'agent', name, start: 0 }], text: `${mention} ` },
        placeholder: undefined,
      }
    : { firstText: NO_TEXT, placeholder: `Type ${mention} to go on with it` };
}
