import type { JSX } from 'react';

import { WhereMoment } from '#src/components/where-moment.tsx';
import { VENICE_STOPS_LATE } from '#src/journeys.ts';

/** The same two moments as on a night on time, 40 minutes later. */
export function WhereLatePage(): JSX.Element {
  return (
    <main>
      <div className="dark:hidden">
        <WhereMoment
          breakfastAt="08:40"
          landscape="lagoon"
          now="08:49"
          placeKey="placeLagoon"
          stops={VENICE_STOPS_LATE}
          titleKey="whereLateMorningTitle"
          wakeUpAt="08:26"
        />
      </div>

      <div className="hidden dark:block">
        <WhereMoment
          breakfastAt="08:40"
          isSnowing
          landscape="alps"
          now="03:38"
          placeKey="placeBrennerSnow"
          stops={VENICE_STOPS_LATE}
          titleKey="whereLateTitle"
          wakeUpAt="08:26"
        />
      </div>
    </main>
  );
}
