import type { Placeholder } from '@soba/bridge/message-texts';
import type { JSX } from 'react';

import { splitText } from '@soba/bridge/message-texts';

import { variableVariants } from './variable-variants.ts';

interface MessagePartsProps {
  readonly placeholders: readonly Placeholder[];
  readonly text: string;
}

// A text of a message to read, with its variables as blocks.
export function MessageParts({ placeholders, text }: MessagePartsProps): JSX.Element {
  // The same word can stand twice in a text, so its place is its name.
  const parts = [...splitText(text, placeholders).entries()];

  return (
    <>
      {parts.map(([index, { placeholder, text: part }]) =>
        placeholder === null ? (
          part
        ) : (
          <span className={variableVariants()} key={`${index}|${part}`}>
            {part}
          </span>
        ),
      )}
    </>
  );
}
