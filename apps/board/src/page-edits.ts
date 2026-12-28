import type { BoardMessage } from '@soba/bridge';
import type { MessageAddress } from '@soba/bridge/message-texts';

import { hasSamePlaceholders } from '@soba/bridge/message-texts';

import type { TextEdit, TextPlace } from '#server/text-edit.ts';

export type PageEdits = Extract<BoardMessage, { type: 'edits' }>['edits'];

// A new text for one place in a message file. The server has it, or this person writes it now.
export type TextChange = Pick<TextEdit, keyof TextPlace | 'from' | 'placeholders' | 'to'>;

export function isSameMessage(message: MessageAddress, other: MessageAddress): boolean {
  return message.catalog === other.catalog && message.key === other.key;
}

export function toPlaceName({ catalog, key, locale, path }: TextPlace): string {
  return JSON.stringify([catalog, key, locale, path]);
}

// What a page in one language shows in place of its own texts. A later change of a place takes the place of
// an earlier one. While somebody writes, a text can miss a variable, and the page then keeps the one before.
export function toPageEdits(changes: readonly TextChange[], locale: string): PageEdits {
  const latest = new Map<string, TextChange>();

  for (const change of changes) {
    if (change.locale === locale && hasSamePlaceholders(change.to, change, [])) {
      latest.set(toPlaceName(change), change);
    }
  }

  const messages = Map.groupBy(latest.values(), ({ catalog, key }) =>
    JSON.stringify([catalog, key]),
  );

  return [...messages.values()].flatMap((texts) =>
    texts.slice(0, 1).map(({ catalog, key }) => ({
      catalog,
      key,
      texts: texts.map(({ from, placeholders, to }) => ({ from, placeholders, to })),
    })),
  );
}
