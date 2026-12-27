import type { JSX } from 'react';

import type { SideBySide } from './view.ts';

import { useBoard } from './board-context.ts';
import { LanguageSelect } from './language-select.tsx';
import { LANGUAGES } from './languages.ts';
import { ThemeToggle } from './theme-toggle.tsx';

interface ThemeAndLanguageProps {
  // Side by side, the canvas shows each value of this part, so nobody picks one.
  readonly sideBySide: SideBySide | null;
}

// The theme and the language of the pages.
export function ThemeAndLanguage({ sideBySide }: ThemeAndLanguageProps): JSX.Element {
  const { changeView, view } = useBoard();

  return (
    <>
      {sideBySide !== 'theme' && <ThemeToggle />}

      {sideBySide !== 'locale' && (
        <LanguageSelect
          languages={LANGUAGES}
          value={view.locale}
          onValueChange={(locale) => {
            changeView({ locale });
          }}
        />
      )}
    </>
  );
}
