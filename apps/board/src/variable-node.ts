import type { EditorConfig, StaticNodeConfigRecord } from 'lexical';

import { TextNode } from 'lexical';

import { variableVariants } from './variable-variants.ts';

// A variable of a message in the editor. It is one block: nobody changes a part of its name.
export class VariableNode extends TextNode {
  public override $config(): StaticNodeConfigRecord<'variable', { extends: typeof TextNode }> {
    return this.config('variable', { extends: TextNode });
  }

  public override createDOM(config: EditorConfig): HTMLElement {
    const element = super.createDOM(config);

    element.className = variableVariants();

    return element;
  }
}
