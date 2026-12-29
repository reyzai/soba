import type { Placeholder } from '@soba/bridge/message-texts';

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { HISTORY_MERGE_TAG } from 'lexical';
import { useEffect } from 'react';

import { readMessage, writeMessage } from './message-content.ts';
import { useEditorForm } from './use-editor-form.ts';

export interface MessageSyncProps {
  readonly isReadOnly: boolean;
  readonly onChange: (text: string) => void;
  readonly onSubmit: () => void;
  readonly placeholders: readonly Placeholder[];
  readonly value: string;
}

// The editor holds its own text. This part tells the board of each change, and gives the editor a text from
// outside, such as one that a teammate saved.
export function MessageSync(props: MessageSyncProps): null {
  const { isReadOnly, onChange, onSubmit, placeholders, value } = props;
  const [editor] = useLexicalComposerContext();

  useEffect(() => {
    if (editor.read(readMessage) !== value) {
      editor.update(
        () => {
          writeMessage(value, placeholders);
        },
        { discrete: true, tag: HISTORY_MERGE_TAG },
      );
    }
  }, [editor, placeholders, value]);

  useEditorForm({
    isReadOnly,
    onChange: () => {
      const text = editor.read(readMessage);

      if (text !== value) {
        onChange(text);
      }
    },
    onSubmit,
  });

  return null;
}
