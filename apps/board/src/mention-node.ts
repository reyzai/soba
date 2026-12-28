import type { EditorConfig, StaticNodeConfigRecord } from 'lexical';

import { $create, $getState, $setState, createState, TextNode } from 'lexical';

import type { Mention } from '#server/mention.ts';

import { MENTION } from '#server/mention.ts';

import { mentionVariants } from './mention-variants.ts';
import { toMentionText } from './mention.ts';

const mentionState = createState('mention', {
  parse: (value) => MENTION.safeParse(value).data ?? null,
});

// Somebody whom a comment names. It is one block: a Backspace takes the whole name.
export class MentionNode extends TextNode {
  public override $config(): StaticNodeConfigRecord<'mention', { extends: typeof TextNode }> {
    return this.config('mention', { extends: TextNode });
  }

  public override createDOM(config: EditorConfig): HTMLElement {
    const element = super.createDOM(config);

    element.className = mentionVariants();

    return element;
  }
}

export function createMention(mention: Mention): MentionNode {
  const node = $create(MentionNode).setTextContent(toMentionText(mention)).setMode('token');

  return $setState(node, mentionState, mention);
}

export function readMention(node: MentionNode): Mention | null {
  return $getState(node, mentionState);
}
