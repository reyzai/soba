import type { JSX } from 'react';

interface CommandProps {
  readonly children: string;
}

// A command for the terminal. A click selects it.
export function Command({ children }: CommandProps): JSX.Element {
  return (
    <code
      className="mt-4 rounded-lg bg-raised px-3 py-1.5 font-mono text-xs text-text shadow-raised select-all"
      data-tauri-drag-region="false"
    >
      {children}
    </code>
  );
}
