import type { JSX } from 'react';

import type { SideBySide } from './view.ts';

import { SizeControls } from './size-controls.tsx';
import { ThemeAndLanguage } from './theme-and-language.tsx';

interface ViewControlsProps {
  // Side by side, the canvas shows each value of this part, so nobody picks one.
  readonly sideBySide: SideBySide | null;
}

export function ViewControls({ sideBySide }: ViewControlsProps): JSX.Element {
  return (
    // In a narrow panel it takes a row of its own, under the title and the people.
    <fieldset
      aria-label="View"
      className="flex min-w-0 flex-wrap items-center justify-end gap-2 @max-3xl/header:order-last @max-3xl/header:w-full @3xl/header:shrink-0"
    >
      <SizeControls areAllShown={sideBySide === 'viewport'} />
      <ThemeAndLanguage sideBySide={sideBySide} />
    </fieldset>
  );
}
