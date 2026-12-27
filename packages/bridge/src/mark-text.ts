import type { MessageAddress } from './message-texts.ts';

import { addMark } from './marks.ts';
import { TAG } from './text-tags.ts';

export type { MessageAddress } from './message-texts.ts';

/*
 * Marks a message that a component writes in segments: the texts before, between and after its elements.
 * Give every segment, also an empty one, because a new text can have words there.
 */
export function markSegments(segments: readonly string[], address: MessageAddress): string[] {
  return segments.map((_text, index) => addMark({ ...address, index, segments }));
}

/*
 * Marks the text of a message, with its values in it, so the board can tell which message stands there.
 * The mark has no width. A tag in the text, such as `<b>`, stays, and the text on each side of it gets a
 * mark of its own.
 */
export function markText(text: string, address: MessageAddress): string {
  const tags = text.match(TAG) ?? [];
  const segments = markSegments(text.split(TAG), address);

  return segments.map((segment, index) => segment + (tags[index] ?? '')).join('');
}
