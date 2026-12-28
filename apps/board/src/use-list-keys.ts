import type { LexicalCommand } from 'lexical';

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import {
  BLUR_COMMAND,
  COMMAND_PRIORITY_CRITICAL,
  COMMAND_PRIORITY_LOW,
  KEY_ARROW_DOWN_COMMAND,
  KEY_ARROW_UP_COMMAND,
  KEY_ENTER_COMMAND,
  KEY_ESCAPE_COMMAND,
  KEY_TAB_COMMAND,
  mergeRegister,
} from 'lexical';
import { useEffect, useEffectEvent } from 'react';

interface ListKeys {
  readonly isOpen: boolean;
  // The focus leaves the field.
  readonly onBlur: () => void;
  readonly onClose: () => void;
  // Goes this many rows down.
  readonly onMove: (step: number) => void;
  // False when no row is there to pick.
  readonly onPick: () => boolean;
}

// The keys of a list under the field, which keeps the focus. The list takes them before the field and the popover of
// the comment do.
export function useListKeys({ isOpen, onBlur, onClose, onMove, onPick }: ListKeys): void {
  const [editor] = useLexicalComposerContext();

  // Whether the list takes the key.
  const press = useEffectEvent((key: 'close' | 'down' | 'enter' | 'tab' | 'up'): boolean => {
    if (key === 'down' || key === 'up') {
      onMove(key === 'down' ? 1 : -1);

      return true;
    }

    if (key !== 'close' && onPick()) {
      return true;
    }

    onClose();

    // With no row, a Tab goes on to the next field.
    return key !== 'tab';
  });

  const leave = useEffectEvent(onBlur);

  useEffect(() => {
    if (!isOpen) {
      return undefined;
    }

    function register<Press extends KeyboardEvent | null>(
      command: LexicalCommand<Press>,
      key: Parameters<typeof press>[0],
    ): () => void {
      return editor.registerCommand(
        command,
        (event) => {
          // The Enter of a composed word belongs to that word.
          if (editor.isComposing() || !press(key)) {
            return false;
          }

          event?.preventDefault();
          event?.stopImmediatePropagation();

          return true;
        },
        COMMAND_PRIORITY_CRITICAL,
      );
    }

    return mergeRegister(
      register(KEY_ARROW_DOWN_COMMAND, 'down'),
      register(KEY_ARROW_UP_COMMAND, 'up'),
      register(KEY_ENTER_COMMAND, 'enter'),
      register(KEY_ESCAPE_COMMAND, 'close'),
      register(KEY_TAB_COMMAND, 'tab'),
      editor.registerCommand(
        BLUR_COMMAND,
        () => {
          leave();

          return false;
        },
        COMMAND_PRIORITY_LOW,
      ),
    );
  }, [editor, isOpen]);
}
