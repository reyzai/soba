import type { Mention } from '#server/mention.ts';
import type { Comment } from '#server/thread.ts';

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

export function hasMentionOf({ mentions = [] }: Comment, personId: string | undefined): boolean {
  return mentions.some((mention) => mention.kind === 'person' && mention.id === personId);
}
