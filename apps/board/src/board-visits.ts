import { useEffect, useState } from 'react';
import { z } from 'zod';

import { readSavedChoice, saveChoice } from './saved-choice.ts';

const STORAGE_KEY = 'soba-opened-boards';

// More than a project has. The oldest visit goes first.
const MAX_BOARDS = 200;

const NAMES = z.array(z.string());

// The boards that this browser opened.
function readOpenedBoards(): ReadonlySet<string> {
  return new Set(readSavedChoice(NAMES, STORAGE_KEY));
}

function saveOpenedBoard(name: string): void {
  const others = [...readOpenedBoards()].filter((other) => other !== name);

  saveChoice(STORAGE_KEY, JSON.stringify([...others, name].slice(-MAX_BOARDS)));
}

// Reads the boards as they were when this board opened, so this visit counts from the next one on.
export function useOpenedBoards(openBoard: string | undefined): ReadonlySet<string> {
  const [visit, setVisit] = useState(() => ({
    board: openBoard,
    openedBoards: readOpenedBoards(),
  }));

  if (visit.board !== openBoard) {
    setVisit({ board: openBoard, openedBoards: readOpenedBoards() });
  }

  useEffect(() => {
    if (openBoard !== undefined) {
      saveOpenedBoard(openBoard);
    }
  }, [openBoard]);

  return visit.openedBoards;
}
