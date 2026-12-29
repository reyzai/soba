import type { Mention } from '#server/mention.ts';
import type { Comment } from '#server/thread.ts';

import { MAX_MENTIONS, MAX_TEXT_LENGTH } from '#server/thread.ts';

// What a person writes: the text, and where it names somebody.
export interface CommentText {
  readonly mentions: readonly Mention[];
  readonly text: string;
}

export const NO_TEXT: CommentText = { mentions: [], text: '' };

export function toMentionText({ name }: Pick<Mention, 'name'>): string {
  return `@${name}`;
}

export function removeOuterSpace({ mentions, text }: CommentText): CommentText {
  const shift = text.length - text.trimStart().length;

  return {
    mentions: mentions.map((mention) => ({ ...mention, start: mention.start - shift })),
    text: text.trim(),
  };
}

export function isSameText(one: CommentText, other: CommentText): boolean {
  return JSON.stringify([one.text, one.mentions]) === JSON.stringify([other.text, other.mentions]);
}

export interface CommentPart {
  readonly mention: Mention | null;
  readonly start: number;
  readonly text: string;
}

// The words and the mentions of a text, in their order. A mention that does not fit its text stays as words.
export function splitMentions({ mentions, text }: CommentText): readonly CommentPart[] {
  const parts: CommentPart[] = [];
  let end = 0;

  for (const mention of mentions.toSorted((one, other) => one.start - other.start)) {
    const name = toMentionText(mention);
    const { start } = mention;

    if (start >= end && text.startsWith(name, start)) {
      parts.push(
        { mention: null, start: end, text: text.slice(end, start) },
        { mention, start, text: name },
      );

      end = start + name.length;
    }
  }

  return [...parts, { mention: null, start: end, text: text.slice(end) }].filter(
    (part) => part.text !== '',
  );
}

// Whether a comment names the person, or is an answer of an agent that they mentioned.
export function isForPerson(
  { author, mentions = [] }: Comment,
  personId: string | undefined,
): boolean {
  return (
    mentions.some((mention) => mention.kind === 'person' && mention.id === personId) ||
    (author.kind === 'person' && author.id === personId && author.agentName !== undefined)
  );
}

// What the text of a comment needs before the server takes it.
export function findTextProblem({ mentions, text }: CommentText): string | null {
  if (text.trim().length > MAX_TEXT_LENGTH) {
    return `A comment has room for ${MAX_TEXT_LENGTH.toLocaleString()} characters. Shorten this one.`;
  }

  return mentions.length > MAX_MENTIONS
    ? `A comment can mention ${MAX_MENTIONS} times. Remove a name.`
    : null;
}
