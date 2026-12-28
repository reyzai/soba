import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getRoot,
  $getSelection,
  COMMAND_PRIORITY_HIGH,
  COMMAND_PRIORITY_LOW,
  FOCUS_COMMAND,
  HISTORY_MERGE_TAG,
  KEY_ENTER_COMMAND,
} from 'lexical';
import { useEffect, useEffectEvent } from 'react';

import type { CommentText } from './mention.ts';

import { readComment, writeComment } from './comment-content.ts';
import { isSameText } from './mention.ts';

export interface CommentSyncProps {
  readonly isReadOnly: boolean;
  readonly onChange: (comment: CommentText) => void;
  readonly onSubmit: () => void;
  readonly value: CommentText;
}

// The editor holds its own text. This part tells the form of each change, and gives the editor a kept draft.
export function CommentSync({ isReadOnly, onChange, onSubmit, value }: CommentSyncProps): null {
  const [editor] = useLexicalComposerContext();

  const readChange = useEffectEvent((): void => {
    const comment = editor.read(readComment);

    if (!isSameText(comment, value)) {
      onChange(comment);
    }
  });

  const submit = useEffectEvent((event: KeyboardEvent | null): boolean => {
    if (event === null || event.shiftKey || editor.isComposing()) {
      return false;
    }

    event.preventDefault();

    if (!isReadOnly) {
      onSubmit();
    }

    return true;
  });

  useEffect(() => {
    if (!isSameText(editor.read(readComment), value)) {
      editor.update(
        () => {
          const hasCaret = $getSelection() !== null;

          writeComment(value);

          if (hasCaret) {
            $getRoot().selectEnd();
          }
        },
        { discrete: true, tag: HISTORY_MERGE_TAG },
      );
    }
  }, [editor, value]);

  // After the first text is in, so it does not count as a change of the person.
  useEffect(() => editor.registerTextContentListener(readChange), [editor]);

  useEffect(
    () => editor.registerCommand(KEY_ENTER_COMMAND, submit, COMMAND_PRIORITY_HIGH),
    [editor],
  );

  // A kept draft goes on at its end.
  useEffect(
    () =>
      editor.registerCommand(
        FOCUS_COMMAND,
        () => {
          if ($getSelection() === null) {
            $getRoot().selectEnd();
          }

          return false;
        },
        COMMAND_PRIORITY_LOW,
      ),
    [editor],
  );

  return null;
}
