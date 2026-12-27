import { useState } from 'react';

// `hand` moves the canvas. `interact` gives the pointer and the wheel to the pages. `comment` places
// a comment with a press, and `text` opens the text that the person presses.
export type CanvasMode = 'comment' | 'hand' | 'interact' | 'text';

interface CanvasModeState {
  readonly changeMode: (mode: CanvasMode) => void;
  readonly mode: CanvasMode;
  // The mode with a held Space.
  readonly pointerMode: CanvasMode;
  // Space gives the Hand mode until its release.
  readonly setIsHandHeld: (isHeld: boolean) => void;
}

export function useCanvasMode(): CanvasModeState {
  const [mode, setMode] = useState<CanvasMode>('hand');
  const [isHandHeld, setIsHandHeld] = useState(false);

  function changeMode(next: CanvasMode): void {
    // A page that keeps the focus would take the keys of the canvas.
    if (next !== 'interact' && document.activeElement instanceof HTMLIFrameElement) {
      document.activeElement.blur();
    }

    setMode(next);
  }

  return { changeMode, mode, pointerMode: isHandHeld ? 'hand' : mode, setIsHandHeld };
}
