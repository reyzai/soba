import type { Placeholder } from '@soba/bridge/message-texts';

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_HIGH, HISTORY_MERGE_TAG, KEY_ENTER_COMMAND } from 'lexical';
import { useEffect, useEffectEvent } from 'react';

import { readMessage, writeMessage } from './message-content.ts';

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

  const readChange = useEffectEvent((): void => {
    const text = editor.read(readMessage);

    if (text !== value) {
      onChange(text);
    }
  });

  const submit = useEffectEvent((event: KeyboardEvent | null): boolean => {
    if (event === null || event.shiftKey || editor.isComposing()) {
      return false;
    }

    event.preventDefault();
    onSubmit();

    return true;
  });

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

  useEffect(() => {
    editor.setEditable(!isReadOnly);
  }, [editor, isReadOnly]);

  // After the first text is in, so it does not count as a change of the person.
  useEffect(() => editor.registerTextContentListener(readChange), [editor]);

  useEffect(
    () => editor.registerCommand(KEY_ENTER_COMMAND, submit, COMMAND_PRIORITY_HIGH),
    [editor],
  );

  return null;
}
