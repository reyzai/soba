import type { JSX, ReactNode } from 'react';

import type { LandscapeName } from '#src/landscapes/landscape.tsx';

import { Landscape } from '#src/landscapes/landscape.tsx';
import { Snowfall } from '#src/landscapes/snowfall.tsx';

// On a small page the words reach further down, so the view starts lower.
const MORE_SKY: Partial<Record<LandscapeName, string>> = {
  alps: 'max-md:pt-18',
  coast: 'max-md:pt-16',
  lagoon: 'max-md:pt-36 md:max-xl:pt-48',
};

interface FullWindowProps {
  readonly children: ReactNode;
  /** In the dark look, the night ends at the horizon. */
  readonly isDawn?: boolean;
  readonly isSnowing?: boolean;
  readonly landscape: LandscapeName;
}

/** The view over the whole width of a page, with the sky behind the words. */
export function FullWindow({
  children,
  isDawn = false,
  isSnowing = false,
  landscape,
}: FullWindowProps): JSX.Element {
  return (
    <div className="relative isolate flex min-h-120 grow flex-col">
      <div
        className="absolute inset-0 -z-10 overflow-hidden"
        data-dawn={isDawn || undefined}
        data-snowing={isSnowing || undefined}
      >
        <Landscape
          className={`size-full ${MORE_SKY[landscape] ?? ''}`}
          hasHighSky={landscape !== 'lagoon'}
          name={landscape}
        />

        {isSnowing && <Snowfall className="mask-t-from-45% mask-t-to-58%" />}
      </div>

      {children}
    </div>
  );
}
