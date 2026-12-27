import type { JSX } from 'react';

interface CanvasNoteProps {
  // Null while there is nothing to say.
  readonly text: string | null;
}

// A line over the canvas. The element stays, so a screen reader hears each new text.
export function CanvasNote({ text }: CanvasNoteProps): JSX.Element {
  return (
    <output>
      {text !== null && (
        <p className="rounded-2xl bg-popover px-3 py-1.5 text-xs text-muted-foreground shadow-raised">
          {text}
        </p>
      )}
    </output>
  );
}
