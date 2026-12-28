import type { JSX } from 'react';

import { AlpsLandscape } from './alps-landscape.tsx';
import { CityLandscape } from './city-landscape.tsx';
import { CoastLandscape } from './coast-landscape.tsx';
import { LagoonLandscape } from './lagoon-landscape.tsx';
import { NorthLandscape } from './north-landscape.tsx';
import { StationLandscape } from './station-landscape.tsx';
import { TunnelLandscape } from './tunnel-landscape.tsx';

const DRAWINGS = {
  alps: AlpsLandscape,
  city: CityLandscape,
  coast: CoastLandscape,
  lagoon: LagoonLandscape,
  north: NorthLandscape,
  station: StationLandscape,
  tunnel: TunnelLandscape,
};

export type LandscapeName = keyof typeof DRAWINGS;

const WHOLE = '0 0 1600 1000';

// More sky above the drawing, for large words.
const WITH_HIGH_SKY = '0 -320 1600 1320';

// The part that a tall window shows, around the thing that a person knows the place by.
const TALL_PARTS: Readonly<Record<LandscapeName, string>> = {
  alps: '500 0 560 1000',
  city: '900 0 560 1000',
  coast: '850 0 560 1000',
  lagoon: '640 0 560 1000',
  north: '230 0 560 1000',
  station: '620 0 560 1000',
  tunnel: '520 0 560 1000',
};

interface LandscapeProps {
  readonly className?: string;
  readonly hasHighSky?: boolean;
  readonly isTall?: boolean;
  readonly name: LandscapeName;
}

export function Landscape({
  className = 'size-full',
  hasHighSky = false,
  isTall = false,
  name,
}: LandscapeProps): JSX.Element {
  const Drawing = DRAWINGS[name];
  const part = hasHighSky ? WITH_HIGH_SKY : WHOLE;

  return (
    <svg
      aria-hidden="true"
      className={className}
      data-landscape={name}
      preserveAspectRatio="xMidYMid slice"
      viewBox={isTall ? TALL_PARTS[name] : part}
    >
      <Drawing />
    </svg>
  );
}
