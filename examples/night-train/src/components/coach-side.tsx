import type { JSX } from 'react';

import { translate } from '#src/messages.ts';

/** The painted wall of a sleeping car, from one edge of the page to the other, behind its windows. */
export function CoachSide(): JSX.Element {
  return (
    <div
      aria-hidden="true"
      className="absolute -inset-x-5 top-0 h-103 bg-frame text-linen/80 md:-inset-x-10 md:h-167 xl:-inset-x-14 xl:h-151"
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
