import type { LexicalNode } from 'lexical';

import { $createLineBreakNode, $createTextNode } from 'lexical';

export function createWords(text: string): LexicalNode[] {
  // A pattern with a group keeps the line breaks.
  const pieces = text.split(/(?<lineBreak>\n)/u).filter((piece) => piece !== '');

  return pieces.map((piece) => (piece === '\n' ? $createLineBreakNode() : $createTextNode(piece)));
}
