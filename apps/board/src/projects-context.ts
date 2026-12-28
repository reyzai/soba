import { createContext, use } from 'react';

import type { ListedProject } from '#server/project.ts';

export interface Project extends ListedProject {
  // Another project of the server has the same name, so this one shows its ID too.
  readonly hasNamesake: boolean;
  // This person never opened it in this browser.
  readonly isNew: boolean;
}

export interface ProjectsContextValue {
  readonly onOpen: (project: Project) => void;
  readonly openProject: Project;
  // All projects of the server, from A to Z.
  readonly projects: readonly Project[];
  // Asks the server for the projects of now.
  readonly refresh: () => void;
  readonly serverName: string;
}

export const ProjectsContext = createContext<ProjectsContextValue | null>(null);

// Null on a server with one project. Nothing on the board then says that there are projects.
export function useProjects(): ProjectsContextValue | null {
  return use(ProjectsContext);
}
