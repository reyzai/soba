import type { JSX } from 'react';

import type { Berth } from '#src/berths.ts';

import { translate } from '#src/messages.ts';

interface BerthButtonProps {
  readonly berth: Berth;
  readonly isChosen: boolean;
  readonly onChoose: () => void;
}

/** A berth from above: the pillow, the blanket, and the head of the person who has it. */
export function BerthButton({
  berth: { isTaken, number },
  isChosen,
  onChoose,
}: BerthButtonProps): JSX.Element {
  if (isTaken) {
    return (
      <span className="relative flex h-15 min-w-0 grow basis-0 overflow-hidden rounded-xl bg-berth md:h-100 md:flex-col xl:h-80">
        <span className="sr-only">{translate('berthTaken', { number })}</span>

        <span className="m-1.5 flex w-9 shrink-0 items-center justify-center rounded-lg bg-pillow md:h-11 md:w-auto xl:h-16">
          <span className="size-6 rounded-full bg-sleeper md:max-xl:size-4" />
        </span>

        <span className="grow rounded-l-2xl bg-blanket md:rounded-t-2xl md:rounded-bl-none" />
      </span>
    );
  }

  return (
    <button
      aria-label={translate('berthFree', { number })}
      aria-pressed={isChosen}
      className={`relative flex h-15 min-w-0 grow basis-0 overflow-hidden rounded-xl outline-offset-2 outline-action focus-visible:outline-3 md:h-100 md:flex-col xl:h-80 ${
        isChosen ? 'bg-lamp text-on-lamp' : 'bg-linen text-on-lamp hover:bg-lamp/60'
      }`}
      onClick={onChoose}
      type="button"
    >
      <span className="m-1.5 w-9 shrink-0 rounded-lg border-2 border-on-lamp/20 bg-linen md:h-11 md:w-auto xl:h-16" />

      <span className="flex grow items-center justify-center border-l-2 border-on-lamp/20 text-xl font-semibold tabular-nums md:border-t-2 md:border-l-0 md:max-xl:text-base">
        {number}
      </span>
    </button>
  );
}
