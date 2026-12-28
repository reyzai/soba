import type { JSX, ReactNode } from 'react';

import type { LandscapeName } from '#src/landscapes/landscape.tsx';

import { Landscape } from '#src/landscapes/landscape.tsx';
import { Snowfall } from '#src/landscapes/snowfall.tsx';

interface FullWindowProps {
  readonly children: ReactNode;
  readonly isSnowing?: boolean;
  readonly landscape: LandscapeName;
}

/** The view over the whole width of a page, with the sky behind the words. */
export function FullWindow({
  children,
  isSnowing = false,
  landscape,
}: FullWindowProps): JSX.Element {
  return (
    <div className="relative isolate flex min-h-120 grow flex-col">
      <div className="absolute inset-0 -z-10 overflow-hidden" data-snowing={isSnowing || undefined}>
        <Landscape hasHighSky name={landscape} />
        {isSnowing && <Snowfall />}
      </div>

      {children}
    </div>
  );
}
