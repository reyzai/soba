import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { Board } from './board.tsx';
import { findOpenBoard, readBoards } from './boards.ts';
import { requestPageIcons } from './find-page-icon.ts';
import { watchFolders } from './folder-stories.ts';
import { connectPages } from './page-messages.ts';
import { room } from './room.ts';
import { watchSessionEnd } from './session-renewal.ts';
import { watchSettings } from './settings.ts';
import { watchVersions } from './version-stories.ts';

requestPageIcons();

const root = document.querySelector('#root');
const boards = await readBoards();
const openBoard = boards === null ? undefined : findOpenBoard(boards);
const watchStories = openBoard === undefined ? watchFolders : watchVersions(openBoard);

connectPages();
watchSettings();
watchSessionEnd();

if (openBoard !== undefined) {
  room.join(openBoard);
}

if (root !== null) {
  createRoot(root).render(
    <StrictMode>
      <Board boards={boards ?? []} openBoard={openBoard} watchStories={watchStories} />
    </StrictMode>,
  );
}
