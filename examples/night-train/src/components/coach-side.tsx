import type { JSX } from 'react';

import { translate } from '#src/messages.ts';

interface CoachSideProps {
  readonly className: string;
}

/** The painted wall of a sleeping car, from one edge of the page to the other, behind its windows. */
export function CoachSide({ className }: CoachSideProps): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className={`absolute -inset-x-5 top-0 bg-frame text-linen/80 md:-inset-x-10 xl:-inset-x-14 ${className}`}
    >
      <div className="h-1.5 bg-gasket" />

      <div className="flex justify-between px-5 pt-2.5 text-sm font-medium md:px-10 xl:px-14">
        <span>{translate('coachLettering')}</span>
        <span className="tabular-nums">61 80 72-90 417-3</span>
      </div>

      <div className="absolute inset-x-0 bottom-3 h-2 bg-stripe" />
      <div className="absolute inset-x-0 bottom-0 h-1.5 bg-gasket" />
    </div>
  );
}
