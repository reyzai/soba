import type { JSX } from 'react';

interface TextConflictProps {
  // What the code has now, or nothing when the text is gone.
  readonly text: string | null;
}

// Why a new text cannot go into the code, and what the person can do.
export function TextConflict({ text }: TextConflictProps): JSX.Element {
  return (
    <p className="text-xs wrap-anywhere text-destructive">
      {text === null
        ? 'The code does not have this text any more. Drop it.'
        : `The code now has “${text}”. Write your text again, or drop it.`}
    </p>
  );
}
