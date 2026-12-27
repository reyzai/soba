import type { JSX, ReactNode } from 'react';

import { Command } from './command.tsx';

interface NoticeProps {
  /** The buttons, with the default one first. */
  readonly children: ReactNode;
  /** A command that the person runs in the terminal. */
  readonly command?: string | undefined;
  readonly text: string;
  readonly title: string;
}

export function Notice({ children, command, text, title }: NoticeProps): JSX.Element {
  return (
    <section className="flex flex-col items-center text-center motion-safe:animate-appear">
      <h1 className="text-xl font-semibold text-balance">{title}</h1>

      <p className="mt-2 max-w-80 text-body text-pretty whitespace-pre-line text-text-quiet">
        {text}
      </p>

      {command !== undefined && <Command>{command}</Command>}
      <div className="mt-6 flex flex-row-reverse gap-2">{children}</div>
    </section>
  );
}
