import type { Placeholder } from '@soba/bridge/message-texts';

import { splitText } from '@soba/bridge/message-texts';
import { $create, $createParagraphNode, $getRoot } from 'lexical';

import { createWords } from './editor-words.ts';
import { VariableNode } from './variable-node.ts';

export function createVariable(text: string): VariableNode {
  return $create(VariableNode).setTextContent(text).setMode('token');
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
