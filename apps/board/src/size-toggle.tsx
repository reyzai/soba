import type { JSX } from 'react';

import { config } from './config.ts';
import { useScreenSize } from './use-screen-size.ts';
import { ViewToggle } from './view-toggle.tsx';

interface SizeToggleProps {
  readonly className?: string;
}

// The configured sizes. None is picked while the pages have a free size.
export function SizeToggle({ className }: SizeToggleProps): JSX.Element {
  const { pickPreset, size } = useScreenSize();

  return (
    <ViewToggle
      className={className}
      items={config.viewports}
      label="Screen size"
      value={size.isFree ? null : size.preset.value}
      onValueChange={pickPreset}
    />
  );
}
