import type { RangeSelection, TextNode } from 'lexical';

import { $createTextNode, $getSelection, $isRangeSelection, $isTextNode } from 'lexical';

import type { Mention } from '#server/mention.ts';

import { createMention } from './mention-node.ts';

// An address such as "ada@lumen.example" is no mention.
const MENTION_START = /(?:^|[\s(])(?<written>@(?:[^\s@][^@]{0,59})?)$/u;

interface TypedMention {
  readonly selection: RangeSelection;
  readonly text: TextNode;
  // From the "@" to the caret.
  readonly written: string;
}

export interface MentionStart {
  // Tells its "@" from each other one in the field.
  readonly id: string;
  // From the "@" to the caret.
  readonly written: string;
}

function findTypedMention(): TypedMention | null {
  const selection = $getSelection();

  if (!$isRangeSelection(selection) || !selection.isCollapsed()) {
    return null;
  }

  const { anchor } = selection;
  const text = anchor.getNode();

  if (!$isTextNode(text) || !text.isSimpleText()) {
    return null;
  }

  const { written } =
    MENTION_START.exec(text.getTextContent().slice(0, anchor.offset))?.groups ?? {};

  return written === undefined ? null : { selection, text, written };
}

// The start of a mention before the caret. Null for other words.
export function readTypedMention(): MentionStart | null {
  const typed = findTypedMention();

  if (typed === null) {
    return null;
  }

  const { selection, text, written } = typed;

  return { id: `${text.getKey()}:${selection.anchor.offset - written.length}`, written };
}

// Puts the mention in the place of the typed name. Null only takes the name away.
export function replaceTypedMention(mention: Mention | null): void {
  const typed = findTypedMention();

  if (typed === null) {
    return;
  }

  const { selection, text, written } = typed;
  const { anchor, focus } = selection;

  anchor.set(text.getKey(), focus.offset - written.length, 'text');

  if (mention === null) {
    selection.removeText();
  } else {
    selection.insertNodes([createMention(mention), $createTextNode(' ')]);
  }
}
