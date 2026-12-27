import { useState } from 'react';

import type { CanvasMode } from './use-canvas-mode.ts';
import type { LoadResults } from './use-state-loads.ts';

import { useBoard } from './board-context.ts';
import { findTargetState } from './use-full-view.ts';

interface CoverModeOptions {
  readonly changeMode: (mode: CanvasMode) => void;
  readonly results: LoadResults;
}

interface CoverMode {
  // The state whose page the keyboard comments on or edits.
  readonly coverTarget: string | undefined;
  readonly startComment: () => void;
  readonly startText: () => void;
}

// The two modes that cover the pages: a press is for the board, and not for the page.
export function useCoverMode({ changeMode, results }: CoverModeOptions): CoverMode {
  const { hasComments, hasTexts } = useBoard();
  const [coverTarget, setCoverTarget] = useState<string>();

  function startMode(mode: 'comment' | 'text'): void {
    changeMode(mode);
    setCoverTarget(findTargetState(results));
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
