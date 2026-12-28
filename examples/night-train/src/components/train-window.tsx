import type { JSX, ReactNode } from 'react';

interface TrainWindowProps {
  readonly children: ReactNode;
  readonly className?: string;
}

/** The window of a coach: a rubber seal, and the bar of the pane that tilts. */
export function TrainWindow({ children, className = '' }: TrainWindowProps): JSX.Element {
  return (
    <div className={`relative isolate overflow-hidden rounded-4xl bg-gasket ${className}`}>
      <div className="absolute inset-1.5 overflow-hidden rounded-3xl">{children}</div>
      <div className="absolute inset-x-1.5 top-1/5 h-1 bg-gasket" />
      <div className="absolute top-1/5 left-1/2 h-2.5 w-12 -translate-x-1/2 rounded-b-md bg-gasket" />
    </div>
  );
}
