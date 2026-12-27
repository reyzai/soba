import type { TextEdit } from '#server/text-edit.ts';

import { formatList } from './format-list.ts';

// Whether a pull request holds this text. It can also hold an earlier one for the same place.
export function isInPullRequest({ publication, to }: TextEdit): boolean {
  return publication?.pullRequest?.text === to;
}

// Who wrote a new text, and whether it is on its way into the code.
export function describeEdit({ people, publication }: TextEdit): string {
  const names = formatList(people.map(({ name }) => name));

  return publication === null ? `New text by ${names}` : `Published text by ${names}`;
}
