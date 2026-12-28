import type { JSX, ReactNode } from 'react';

import { translate } from '#src/messages.ts';

interface CoachBandProps {
  readonly children: ReactNode;
}

/** The painted side of a coach across the page, with the content on it. */
export function CoachBand({ children }: CoachBandProps): JSX.Element {
  return (
    <section className="bg-frame text-linen">
      <div className="h-1.5 bg-gasket" />

      <p
        aria-hidden="true"
        className="flex justify-between px-5 pt-2.5 pb-4 text-sm font-medium opacity-80 md:px-10 xl:px-14"
      >
        <span>{translate('coachLettering')}</span>
        <span className="tabular-nums">61 80 72-90 417-3</span>
      </p>

      <div className="px-5 pb-7 md:px-10 xl:px-14">{children}</div>
      <div className="h-2 bg-stripe" />
      <div className="mt-1.5 h-1.5 bg-gasket" />
    </section>
  );
}
