import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  $getRoot,
  $getSelection,
  COMMAND_PRIORITY_LOW,
  FOCUS_COMMAND,
  HISTORY_MERGE_TAG,
} from 'lexical';
import { useEffect } from 'react';

import type { CommentText } from './mention.ts';

import { readComment, writeComment } from './comment-content.ts';
import { isSameText } from './mention.ts';
import { useEditorForm } from './use-editor-form.ts';

export interface CommentSyncProps {
  readonly isReadOnly: boolean;
  readonly onChange: (comment: CommentText) => void;
  readonly onSubmit: () => void;
  readonly value: CommentText;
}

// The editor holds its own text. This part tells the form of each change, and gives the editor a kept draft.
export function CommentSync({ isReadOnly, onChange, onSubmit, value }: CommentSyncProps): null {
  const [editor] = useLexicalComposerContext();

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

  useEditorForm({
    isReadOnly,
    onChange: () => {
      const comment = editor.read(readComment);

      if (!isSameText(comment, value)) {
        onChange(comment);
      }
    },
    onSubmit,
  });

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
