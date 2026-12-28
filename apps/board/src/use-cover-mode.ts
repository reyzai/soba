import { useState } from 'react';

import type { CanvasMode } from './use-canvas-mode.ts';
import type { ShownLoads } from './use-state-loads.ts';

import { useBoard } from './board-context.ts';
import { findTargetState } from './use-full-view.ts';

interface CoverModeOptions extends Pick<ShownLoads, 'wake'> {
  readonly changeMode: (mode: CanvasMode) => void;
  // The cards that show their page or a picture of it.
  readonly readyNames: ReadonlySet<string>;
}

interface CoverMode {
  // The state whose page the keyboard comments on or edits.
  readonly coverTarget: string | undefined;
  readonly startComment: () => void;
  readonly startText: () => void;
}

// The two modes that cover the pages: a press is for the board, and not for the page.
export function useCoverMode(options: CoverModeOptions): CoverMode {
  const { changeMode, readyNames, wake } = options;
  const { hasComments, hasTexts } = useBoard();
  const [coverTarget, setCoverTarget] = useState<string>();

  function startMode(mode: 'comment' | 'text'): void {
    const target = findTargetState(readyNames);

    changeMode(mode);
    setCoverTarget(target);

    // Only the page itself can say what stands at a point.
    if (target !== undefined) {
      wake(target, 'point');
    }
  }

  return {
    coverTarget,
    startComment: () => {
      if (hasComments) {
        startMode('comment');
      }
    },
    startText: () => {
      if (hasTexts) {
        startMode('text');
      }
    },
  };
}
