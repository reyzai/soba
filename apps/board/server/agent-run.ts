import { z } from 'zod';

import { AGENT_NAME } from '#server/mention.ts';

// A message of a page holds at most 8,192 characters, and a socket keeps these through the sleep of its board.
export const MAX_AGENT_RUNS = 8;

// What the others see of a run on the computer of a person. Its step, its files and its faults stay there.
export const AGENT_RUNS = z
  .array(
    z.object({
      agentName: AGENT_NAME,
      status: z.enum(['waits', 'works']),
      threadId: z.number(),
    }),
  )
  .max(MAX_AGENT_RUNS);

export type SharedAgentRun = z.infer<typeof AGENT_RUNS>[number];
