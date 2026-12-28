import type { JSX } from 'react';

import { useId } from 'react';

import { formatDuration } from '#src/format.ts';
import { translate } from '#src/messages.ts';
import { WAKE_UP_TIMES } from '#src/wake-up-times.ts';

interface WakeUpChoiceProps {
  readonly onChoose: (time: string) => void;
  readonly time: string;
}

export function WakeUpChoice({ onChoose, time }: WakeUpChoiceProps): JSX.Element {
  const name = useId();

  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="pb-3 text-lg text-quiet">{translate('wakeUpBefore')}</legend>

      <div className="grid grid-cols-3 gap-2">
        {WAKE_UP_TIMES.map((choice) => (
          <label
            className="flex h-14 items-center justify-center rounded-2xl border-2 border-quiet text-lg font-semibold outline-offset-2 outline-action hover:border-ink has-checked:border-lamp has-checked:bg-lamp has-checked:text-on-lamp has-focus-visible:outline-2"
            key={choice.time}
          >
            <input
              checked={choice.time === time}
              className="sr-only"
              name={name}
              onChange={() => {
                onChoose(choice.time);
              }}
              type="radio"
              value={choice.time}
            />

            {formatDuration(choice.minutesBefore)}
          </label>
        ))}
      </div>
    </fieldset>
  );
}
