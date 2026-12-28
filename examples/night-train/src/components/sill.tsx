import type { JSX, ReactNode } from 'react';

interface SillProps {
  readonly children: ReactNode;
}

export function Sill({ children }: SillProps): JSX.Element {
  return (
    <div className="relative -mt-8 rounded-t-4xl bg-panel p-5 pt-7 md:p-10 xl:px-14">
      {children}
    </div>
  );
}
