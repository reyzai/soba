import type { JSX } from 'react';

import darkIcon from './assets/icon-dark.png';
import lightIcon from './assets/icon-light.png';

export function AppIcon(): JSX.Element {
  return (
    <picture>
      <source media="(prefers-color-scheme: dark)" srcSet={darkIcon} />
      <img alt="" className="size-24" draggable={false} height={96} src={lightIcon} width={96} />
    </picture>
  );
}
