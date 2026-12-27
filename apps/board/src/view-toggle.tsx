import type { JSX } from 'react';

import { ToggleGroup } from '@soba/ui/components/ui/toggle-group';
import { cn } from '@soba/ui/lib/utils';

import type { ViewChoiceItem } from './view-choice.tsx';

import { ViewChoice } from './view-choice.tsx';

interface ViewToggleProps<Value extends string> {
  readonly className?: string | undefined;
  readonly items: readonly (ViewChoiceItem & { readonly value: Value })[];
  readonly label: string;
  readonly onValueChange: (value: Value) => void;
  // Null presses none of them.
  readonly value: Value | null;
}

export function ViewToggle<Value extends string>({
  className,
  items,
  label,
  onValueChange,
  value,
}: ViewToggleProps<Value>): JSX.Element {
  // A press on the pressed choice leaves no value, so the picked one stays.
  function pickValue([pressed]: readonly string[]): void {
    const picked = items.find((item) => item.value === pressed)?.value;

    if (picked !== undefined) {
      onValueChange(picked);
    }
  }

  return (
    <ToggleGroup
      aria-label={label}
      className={cn(
        'rounded-full *:h-6 data-[variant=segmented]:data-[size=sm]:rounded-full',
        className,
      )}
      onValueChange={pickValue}
      size="sm"
      value={value === null ? [] : [value]}
      variant="segmented"
    >
      {/* The 2 px track around 24 px choices matches the 28 px height of the selects. */}
      {items.map((item) => (
        <ViewChoice item={item} key={item.value} />
      ))}
    </ToggleGroup>
  );
}
