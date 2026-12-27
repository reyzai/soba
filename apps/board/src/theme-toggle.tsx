import type { JSX } from 'react';

import { useBoard } from './board-context.ts';
import { THEMES } from './themes.ts';
import { ViewToggle } from './view-toggle.tsx';

// The theme of the pages. The board has its own, in the settings.
export function ThemeToggle(): JSX.Element {
  const { changeView, view } = useBoard();

  return (
    <ViewToggle
      items={THEMES}
      label="Screen theme"
      value={view.theme}
      onValueChange={(theme) => {
        changeView({ theme });
      }}
    />
  );
}
