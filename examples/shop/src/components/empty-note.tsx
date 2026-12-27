import type { JSX, ReactNode } from 'react';

interface EmptyNoteProps {
  readonly children?: ReactNode;
  readonly description: string;
  readonly title: string;
}

export function EmptyNote({ children, description, title }: EmptyNoteProps): JSX.Element {
  return (
    <section className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-line px-6 py-16 text-center">
      <h2 className="text-lg font-medium">{title}</h2>
      <p className="mb-4 text-quiet">{description}</p>
      {children}
    </section>
  );
}
