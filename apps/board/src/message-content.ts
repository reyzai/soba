import type { Placeholder } from '@soba/bridge/message-texts';
import type { LexicalNode } from 'lexical';

import { splitText } from '@soba/bridge/message-texts';
import {
  $create,
  $createLineBreakNode,
  $createParagraphNode,
  $createTextNode,
  $getRoot,
} from 'lexical';

import { VariableNode } from './variable-node.ts';

export function createVariable(text: string): VariableNode {
  return $create(VariableNode).setTextContent(text).setMode('token');
}

function createWords(text: string): LexicalNode[] {
  // A pattern with a group keeps the line breaks.
  const pieces = text.split(/(?<lineBreak>\n)/u).filter((piece) => piece !== '');

  return pieces.map((piece) => (piece === '\n' ? $createLineBreakNode() : $createTextNode(piece)));
}

// Puts a text of a message into the editor, with each variable as a block.
export function writeMessage(text: string, placeholders: readonly Placeholder[]): void {
  const nodes = splitText(text, placeholders).flatMap(({ placeholder, text: part }) =>
    placeholder === null ? createWords(part) : [createVariable(part)],
  );

  $getRoot()
    .clear()
    .append($createParagraphNode().append(...nodes));
}

export function readMessage(): string {
  return $getRoot().getTextContent();
}
