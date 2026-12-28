import type { JSX } from 'react';

import { WhereMoment } from '#src/components/where-moment.tsx';
import { VENICE_STOPS_LATE } from '#src/journeys.ts';

export function WhereLatePage(): JSX.Element {
  return (
    <main>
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
    </main>
  );
}
