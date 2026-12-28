import type { JSX } from 'react';

import { useState } from 'react';

import type { Journey } from '#src/journeys.ts';

import { ClosedJourney } from './closed-journey.tsx';
import { CoachRow } from './coach-row.tsx';
import { OpenJourney } from './open-journey.tsx';

interface JourneyWindowsProps {
  readonly journeys: readonly Journey[];
}

/** One window for each place. The open one is the widest, and a press opens another one. */
export function JourneyWindows({ journeys }: JourneyWindowsProps): JSX.Element {
  const [chosenTrain, setChosenTrain] = useState<string | null>(null);
  const openTrain = chosenTrain ?? journeys[0]?.train;

  return (
    <CoachRow smallWindows={4}>
      {journeys.map((journey) =>
        journey.train === openTrain ? (
          <OpenJourney journey={journey} key={journey.train} />
        ) : (
          <ClosedJourney
            journey={journey}
            key={journey.train}
            onOpen={() => {
              setChosenTrain(journey.train);
            }}
          />
        ),
      )}
    </CoachRow>
  );
}
