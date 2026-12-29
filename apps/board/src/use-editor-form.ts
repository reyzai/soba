import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { COMMAND_PRIORITY_HIGH, KEY_ENTER_COMMAND } from 'lexical';
import { useEffect, useEffectEvent } from 'react';

interface EditorForm {
  readonly isReadOnly: boolean;
  readonly onChange: () => void;
  readonly onSubmit: () => void;
}

// Makes the editor a field of a form: Enter sends it, and Shift+Enter starts a line. A component calls it after the
// effect that writes the first text, so that text does not count as a change of the person.
export function useEditorForm({ isReadOnly, onChange, onSubmit }: EditorForm): void {
  const [editor] = useLexicalComposerContext();

  const readChange = useEffectEvent(onChange);

  const submit = useEffectEvent((event: KeyboardEvent | null): boolean => {
    if (event === null || event.shiftKey || editor.isComposing()) {
      return false;
    }

    event.preventDefault();
    onSubmit();

    return true;
  });

  // A read-only editor takes no key, so a second Enter sends nothing.
  useEffect(() => {
    editor.setEditable(!isReadOnly);
  }, [editor, isReadOnly]);

  useEffect(() => editor.registerTextContentListener(readChange), [editor]);

  useEffect(
    () => editor.registerCommand(KEY_ENTER_COMMAND, submit, COMMAND_PRIORITY_HIGH),
    [editor],
  );
}
