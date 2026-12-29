import type { RunThread } from '@soba/desktop/shell';

import type { CommentText } from './mention.ts';

import { findAgent } from './agent-names.ts';
import { canRunAgents, claimRuns, startRuns } from './agent-run-requests.ts';
import { markMissedStart } from './agent-runs.ts';

// The answer of the app to a claim. Null for a comment that starts no agent.
export type AgentClaim = Promise<string | null> | null;

// Call it in the press of the person, before the first `await`. The app sees that press, and keeps the text.
export function claimMentionedAgents({ mentions, text }: CommentText): AgentClaim {
  const agents = new Set(
    mentions.flatMap(({ kind, name }) => (kind === 'agent' ? (findAgent(name) ?? []) : [])),
  );

  return canRunAgents() && agents.size > 0 ? claimRuns([...agents], text) : null;
}

// Starts them once the server has the comment. The thread says so when the app refuses.
export async function startMentionedAgents(
  claiming: NonNullable<AgentClaim>,
  thread: RunThread,
  commentId: number,
): Promise<void> {
  const claim = await claiming;

  if (claim === null || !(await startRuns(claim, thread))) {
    markMissedStart(commentId);
  }
}
