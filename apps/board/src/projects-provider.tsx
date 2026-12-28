import type { JSX, ReactNode } from 'react';

import { startTransition, useEffect, useMemo, useState } from 'react';

import type { ListedProject, ProjectList } from '#server/project.ts';
import type { PublishedBoard } from '#server/published-board.ts';

import type { Project } from './projects-context.ts';

import { AddProjectDialog } from './add-project-dialog.tsx';
import { readBoards } from './boards.ts';
import { OpenProjectContext } from './open-project.ts';
import { readProjectVisits, saveProjectVisit } from './project-visits.ts';
import { ProjectsContext } from './projects-context.ts';
import { isEmptyProject, readProjects, toProjectAddress } from './projects.ts';
import { room } from './room.ts';

interface ProjectsProviderProps {
  // The boards of all projects.
  readonly boards: readonly PublishedBoard[];
  readonly children: ReactNode;
  readonly list: ProjectList;
  // Undefined while the project has no board.
  readonly openBoard: string | undefined;
  readonly openProject: ListedProject;
  // What the commands for a new project name.
  readonly serverAddress?: string;
}

function toProjects(
  projects: readonly ListedProject[],
  openProject: ListedProject,
  visitedIds: ReadonlySet<string>,
): readonly Project[] {
  const namesakes = Map.groupBy(projects, ({ name }) => name.toLowerCase());

  return projects.map((project) => ({
    ...project,
    hasNamesake: (namesakes.get(project.name.toLowerCase()) ?? []).length > 1,
    isNew: project.id !== openProject.id && !visitedIds.has(project.id ?? ''),
  }));
}

// Tells the parts of the board which projects the server has, and keeps where the person was in each one.
export function ProjectsProvider(props: ProjectsProviderProps): JSX.Element {
  const { children, openBoard, openProject, serverAddress = location.origin } = props;
  const [answer, setAnswer] = useState({ boards: props.boards, list: props.list });
  const { boards, list } = answer;
  const [isReachable, setIsReachable] = useState(true);

  // The visit of now counts from the next one on.
  const visitedIds = useMemo(() => new Set(Object.keys(readProjectVisits())), []);

  const { id: openId } = openProject;

  // Somebody can remove the open project. Its menu stays, because the way to the others is there.
  const listed = list.projects.some(({ id }) => id === openId)
    ? list.projects
    : [...list.projects, openProject];

  const projects = toProjects(listed, openProject, visitedIds);
  const shownProject = projects.find(({ id }) => id === openId);

  useEffect(() => {
    const untilUnmount = new AbortController();

    function saveVisit(): void {
      if (openId !== null) {
        saveProjectVisit(openId, { board: openBoard ?? '', place: location.hash });
      }
    }

    saveVisit();
    globalThis.addEventListener('pagehide', saveVisit, { signal: untilUnmount.signal });

    return (): void => {
      untilUnmount.abort();
    };
  }, [openBoard, openId]);

  function refresh(): void {
    startTransition(async () => {
      const [newBoards, { isSignedOut, list: newList }] = await Promise.all([
        readBoards(),
        readProjects(),
      ]);

      setIsReachable(isSignedOut || newList !== null);

      if (isSignedOut) {
        room.endSession();
      }

      // A server that fails gives no list, and the last one stays.
      if (newList === null) {
        return;
      }

      const project = newList.projects.find(({ id }) => id === openId);
      const isEmpty = project !== undefined && isEmptyProject(project, newList.projects);

      // The page of a project without boards is wrong when somebody published one, or removed the project.
      if (openBoard === undefined && !isEmpty) {
        location.assign(
          project === undefined ? location.pathname : toProjectAddress(project, newBoards ?? []),
        );

        return;
      }

      setAnswer({ boards: newBoards ?? [], list: newList });
    });
  }

  const open =
    shownProject === undefined ? null : { project: shownProject, serverName: list.serverName };

  const context =
    shownProject === undefined
      ? null
      : {
          isReachable,
          onOpen: (project: Project): void => {
            if (project.id !== openId) {
              location.assign(toProjectAddress(project, boards));
            }
          },
          openProject: shownProject,
          projects,
          refresh,
          serverAddress,
          serverName: list.serverName,
        };

  return (
    <OpenProjectContext value={open}>
      <ProjectsContext value={context}>
        {children}
        {context !== null && <AddProjectDialog context={context} />}
      </ProjectsContext>
    </OpenProjectContext>
  );
}
