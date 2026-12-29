import { z } from 'zod';

const MAX_PERSON_NAME_LENGTH = 200;
const MAX_ID_LENGTH = 64;

const START = z.int().nonnegative();

// The agents that the Mac app can start.
export const AGENT_NAME = z.enum(['Udon', 'Claude Code', 'Codex']);

export type AgentName = z.infer<typeof AGENT_NAME>;

// Where the text names somebody. The text itself holds "@" and the name, so an older app and an agent read it too.
export const MENTION = z.discriminatedUnion('kind', [
  // An agent of the author. Nobody can mention the agent of another person.
  z.object({ kind: z.literal('agent'), name: AGENT_NAME, start: START }),
  z.object({
    id: z.string().max(MAX_ID_LENGTH),
    kind: z.literal('person'),
    name: z.string().min(1).max(MAX_PERSON_NAME_LENGTH),
    start: START,
  }),
]);

export type Mention = z.infer<typeof MENTION>;

export type PersonMention = Extract<Mention, { kind: 'person' }>;

export function findPersonMentions(mentions: readonly Mention[] = []): readonly PersonMention[] {
  return mentions.filter((mention) => mention.kind === 'person');
}

export function isMentionInText(text: string, { name, start }: Mention): boolean {
  return text.startsWith(`@${name}`, start);
}

// Whether each one stands in the text, after the end of the one before.
export function hasMentionsInText(text: string, mentions: readonly Mention[] = []): boolean {
  let end = 0;

  return mentions.every((mention) => {
    const { name, start } = mention;
    const isInText = start >= end && isMentionInText(text, mention);

    end = start + name.length + 1;

    return isInText;
  });
}
