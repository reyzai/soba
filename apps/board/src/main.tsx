import type { JSX } from 'react';

import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { findOpenBoard, readBoards } from './boards.ts';
import { requestIcons } from './find-page-icon.ts';
import { watchFolders } from './folder-stories.ts';
import { LocalPage } from './local-page.tsx';
import { LOCAL_PROJECT } from './local-project.ts';
import { connectPages } from './page-messages.ts';
import { watchPageUses } from './page-uses.ts';
import { findBoardAddress, findOpenProject, isEmptyProject, readProjects } from './projects.ts';
import { room } from './room.ts';
import { ServerPage } from './server-page.tsx';
import { watchSessionEnd } from './session-renewal.ts';
import { watchSettings } from './settings.ts';
import { watchVersions } from './version-stories.ts';

const root = document.querySelector('#root');
const [boards, { list }] = await Promise.all([readBoards(), readProjects()]);

function openPage(): JSX.Element | null {
  if (boards === null) {
    requestIcons([LOCAL_PROJECT]);

    return <LocalPage watchStories={watchFolders} />;
  }

  const { projects, serverName } = list ?? { projects: [], serverName: '' };
  const openProject = findOpenProject(projects);
  const openBoard = findOpenBoard(boards, openProject?.firstBoard);
  const address = findBoardAddress({ boards, openBoard, projects });

  requestIcons(projects);

  // The page has the settings of another board. The server gives the ones of this board to its own address.
  if (address !== null) {
    location.replace(address);

    return null;
  }

  if (openProject === undefined || !isEmptyProject(openProject, projects)) {
    room.join(openBoard);
  }

  return (
    <ServerPage
      boards={boards}
      list={{ projects, serverName }}
      openBoard={openBoard}
      watchStories={watchVersions(openBoard)}
    />
  );
}

const page = openPage();

connectPages();
watchPageUses();
watchSettings();
watchSessionEnd();

if (root !== null && page !== null) {
  createRoot(root).render(<StrictMode>{page}</StrictMode>);
}
