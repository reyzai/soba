import type { JSX } from 'react';

import { WhereMoment } from '#src/components/where-moment.tsx';
import { VENICE_STOPS } from '#src/journeys.ts';

/** The dark look is the night of the journey and the light one its morning, so each has its own place. */
export function WherePage(): JSX.Element {
  return (
    <main>
      <div className="dark:hidden">
        <WhereMoment
          breakfastAt="08:00"
          landscape="lagoon"
          now="08:09"
          placeKey="placeLagoon"
          stops={VENICE_STOPS}
          titleKey="whereMorningTitle"
          wakeUpAt="07:46"
        />
      </div>

      <div className="hidden dark:block">
        <WhereMoment
          breakfastAt="08:00"
          landscape="alps"
          now="02:58"
          placeKey="placeBrenner"
          stops={VENICE_STOPS}
          titleKey="whereTitle"
          wakeUpAt="07:46"
        />
      </div>
    </main>
  );
}
