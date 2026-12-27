import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { TabsTrigger } from '@soba/ui/components/ui/tabs';

import type { SettingsPane } from './open-dialog.ts';

// A strong colour that each hue has on a screen of sRGB.
const TILE_CHROMA = 0.18;

interface SettingsTabProps {
  // The colour of the tile behind the icon. It stays with each colour of the app.
  readonly hue: number;
  readonly label: string;
  readonly symbol: string;
  readonly value: SettingsPane;
}

export function SettingsTab({ hue, label, symbol, value }: SettingsTabProps): JSX.Element {
  return (
    <TabsTrigger
      className="justify-start gap-2 border-0 text-foreground hover:bg-hover data-active:bg-raised data-active:shadow-raised contrast-more:data-active:outline dark:data-active:bg-raised"
      value={value}
    >
      <span
        className="flex size-5 shrink-0 items-center justify-center rounded-tile bg-swatch text-white"
        style={{ '--hue': hue, '--swatch-chroma': TILE_CHROMA }}
      >
        <BoardIcon className="size-3.75" symbol={symbol} />
      </span>

      {label}
    </TabsTrigger>
  );
}
