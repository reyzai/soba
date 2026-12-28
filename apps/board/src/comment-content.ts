import { $createParagraphNode, $getRoot, $isElementNode } from 'lexical';

import type { Mention } from '#server/mention.ts';

import type { CommentText } from './mention.ts';

import { createWords } from './editor-words.ts';
import { createMention, MentionNode, readMention } from './mention-node.ts';
import { splitMentions } from './mention.ts';

export function writeComment(comment: CommentText): void {
  const nodes = splitMentions(comment).flatMap(({ mention, text }) =>
    mention === null ? createWords(text) : [createMention(mention)],
  );

  $getRoot()
    .clear()
    .append($createParagraphNode().append(...nodes));
}

export function readComment(): CommentText {
  const paragraph = $getRoot().getFirstChild();
  const mentions: Mention[] = [];
  let text = '';

  for (const node of $isElementNode(paragraph) ? paragraph.getChildren() : []) {
    const mention = node instanceof MentionNode ? readMention(node) : null;

    if (mention !== null) {
      mentions.push({ ...mention, start: text.length });
    }

    text += node.getTextContent();
  }

  return { mentions, text };
}
