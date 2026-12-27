import type { JSX, ReactNode } from 'react';

import { Command } from './command.tsx';

/** The smallest window has room for four large lines. The title can hold the host of a server, with 253 letters. */
const LONGEST_LARGE_TITLE = 80;

interface NoticeProps {
  /** The buttons, with the default one first. */
  readonly children: ReactNode;
  /** A command that the person runs in the terminal. */
  readonly command?: string | undefined;
  /** What went wrong after a press on a button. */
  readonly fault?: string | null;
  readonly text: string;
  readonly title: string;
}

export function Notice({ children, command, fault = null, text, title }: NoticeProps): JSX.Element {
  return (
    <section className="flex flex-col items-center text-center motion-safe:animate-appear">
      <h1
        className="max-w-full text-xl font-semibold text-balance wrap-anywhere data-long:text-xs"
        data-long={title.length > LONGEST_LARGE_TITLE ? '' : undefined}
      >
        {title}
      </h1>

      <p className="mt-2 max-w-80 text-body text-pretty wrap-anywhere whitespace-pre-line text-text-quiet">
        {text}
      </p>

      {command !== undefined && <Command>{command}</Command>}

      {fault !== null && (
        <p className="mt-3 max-w-80 text-xs text-pretty text-destructive" role="alert">
          {fault}
        </p>
      )}

      <div className="mt-6 flex flex-row-reverse gap-2">{children}</div>
    </section>
  );
}
