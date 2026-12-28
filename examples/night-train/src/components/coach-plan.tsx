import type { JSX } from 'react';

import { CABINS } from '#src/berths.ts';
import { translate } from '#src/messages.ts';

import { BerthButton } from './berth-button.tsx';

interface CoachPlanProps {
  readonly chosenBerth: string | null;
  readonly onChoose: (berth: string) => void;
}

/** A sleeping car without its roof. It lies across a wide page and stands on a phone. */
export function CoachPlan({ chosenBerth, onChoose }: CoachPlanProps): JSX.Element {
  return (
    <div className="rounded-4xl bg-frame p-3 text-linen md:rounded-r-none md:pr-0">
      <ol className="flex flex-col gap-1.5 md:flex-row">
        {CABINS.map(({ berths, number }) => {
          const isLit = berths.some((berth) => berth.number === chosenBerth);

          return (
            <li
              className={`flex items-center gap-1.5 rounded-2xl p-1.5 md:grow md:basis-0 md:flex-col md:items-stretch ${
                isLit ? 'bg-floor-lit' : 'bg-floor'
              }`}
              key={number}
            >
              <span className="w-12 text-center text-lg font-semibold tabular-nums md:w-auto">
                <span className="sr-only">{translate('ticketCabin')} </span>
                {number}
              </span>

              <span className="flex grow gap-1.5">
                {berths.map((berth) => (
                  <BerthButton
                    berth={berth}
                    isChosen={berth.number === chosenBerth}
                    key={berth.number}
                    onChoose={() => {
                      onChoose(berth.number);
                    }}
                  />
                ))}
              </span>
            </li>
          );
        })}
      </ol>

      <div className="mt-3 hidden items-center justify-between rounded-xl bg-floor px-5 py-3 md:mr-3 md:flex">
        <span>{translate('planCorridor')}</span>
        <span className="tabular-nums">{translate('planCoach', { number: '14' })}</span>
      </div>
    </div>
  );
}
