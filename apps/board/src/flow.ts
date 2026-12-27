import { z } from 'zod';

// One thing that a person does, and the states before and after it. Each state has the ID of its lists:
// the prefix of its Storybook and the ID of its story.
const FLOW_STEP = z.object({ action: z.string(), from: z.string(), to: z.string() });

const FLOW = z.object({ name: z.string(), steps: FLOW_STEP.array().min(1) });

// The file beside `index.json` that a Storybook can publish.
export const FLOWS = FLOW.array();

export type Flow = z.infer<typeof FLOW>;
export type FlowStep = z.infer<typeof FLOW_STEP>;

// The IDs of the states in the order of the steps, each one once.
export function listFlowStates({ steps }: Pick<Flow, 'steps'>): ReadonlySet<string> {
  return new Set(steps.flatMap(({ from, to }) => [from, to]));
}
