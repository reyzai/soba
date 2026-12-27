import type { JSX } from 'react';

import { useLexicalComposerContext } from '@lexical/react/LexicalComposerContext';
import { Button } from '@soba/ui/components/ui/button';
import { $getRoot, $getSelection, $insertNodes } from 'lexical';

import { capsuleVariants } from './capsule-variants.ts';
import { createVariable } from './message-content.ts';

interface MissingVariablesProps {
  readonly names: readonly string[];
}

// The code fills the variables of a message in, so each one has to stand in the text. A press puts a lost one
// back at the caret.
export function MissingVariables({ names }: MissingVariablesProps): JSX.Element {
  const [editor] = useLexicalComposerContext();

  return (
    <div className="flex flex-wrap items-center gap-1 pt-1 text-xs">
      <span className="text-destructive">Missing</span>

      {[...new Set(names)].map((name) => (
        <Button
          aria-label={`Put ${name} back`}
          className={capsuleVariants()}
          key={name}
          size="xs"
          variant="outline"
          onClick={() => {
            editor.focus();

            editor.update(() => {
              if ($getSelection() === null) {
                $getRoot().selectEnd();
              }

              $insertNodes([createVariable(name)]);
            });
          }}
        >
          {name}
        </Button>
      ))}
    </div>
  );
}
