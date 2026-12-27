import type { ScreenSize } from './screen-size.ts';

import { useBoard } from './board-context.ts';
import { config } from './config.ts';
import { switchFullHeight, toPresetSize } from './screen-size.ts';

interface ScreenSizeState {
  readonly pickPreset: (value: string | undefined) => void;
  readonly size: ScreenSize;
  readonly switchFullHeight: () => void;
}

// The size of the pages, and what the header, the keys and the menu bar change on it.
export function useScreenSize(): ScreenSizeState {
  const { changeView, view } = useBoard();
  const { viewport: size } = view;

  return {
    pickPreset: (value) => {
      const preset = config.viewports.find((one) => one.value === value);

      if (preset !== undefined) {
        changeView({ viewport: toPresetSize(preset, size.isFullHeight) });
      }
    },
    size,
    switchFullHeight: () => {
      changeView({ viewport: switchFullHeight(size) });
    },
  };
}
