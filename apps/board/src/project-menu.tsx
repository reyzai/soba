import type { JSX, RefObject } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';
import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@soba/ui/components/ui/command';

import type { Project } from './projects-context.ts';

import { ProjectName } from './project-name.tsx';
import { ProjectTile } from './project-tile.tsx';
import { PublishTime } from './publish-time.tsx';

// More projects than this need a search. Fewer are all in view.
const MAX_PROJECTS_WITHOUT_SEARCH = 7;

interface ProjectMenuProps {
  // Empty while the menu has a search, which then takes the keys.
  readonly listRef: RefObject<HTMLDivElement | null>;
  readonly onPick: (project: Project) => void;
  readonly openProject: Project;
  readonly projects: readonly Project[];
  readonly serverName: string;
}

// Two projects can have one name. The ID also finds its project.
function toValue({ id, name }: Project): string {
  return `${name} ${id ?? ''}`;
}

export function ProjectMenu(props: ProjectMenuProps): JSX.Element {
  const { listRef, onPick, openProject, projects, serverName } = props;
  const hasSearch = projects.length > MAX_PROJECTS_WITHOUT_SEARCH;

  // The open one is in view first, as the first board of the settings is in the menu of the boards.
  const orderedProjects = [openProject, ...projects.filter(({ id }) => id !== openProject.id)];

  return (
    <Command defaultValue={toValue(openProject)} label="Projects">
      {hasSearch && <CommandInput placeholder="Find a project" />}

      <CommandList className="max-h-96" ref={hasSearch ? undefined : listRef}>
        <CommandEmpty>No project has this name.</CommandEmpty>

        <CommandGroup heading={`Projects on ${serverName}`}>
          {orderedProjects.map((project) => (
            <CommandItem
              className="rounded-md py-1"
              key={project.id}
              value={toValue(project)}
              onSelect={() => {
                onPick(project);
              }}
            >
              <ProjectTile project={project} />

              <span className="flex min-w-0 flex-1 flex-col">
                <span className="flex items-center gap-1.5">
                  <ProjectName className="font-medium" project={project} />

                  {project.isNew && (
                    <Badge size="xs" variant="info-light">
                      New
                    </Badge>
                  )}
                </span>

                <span className="truncate text-xs text-muted-foreground">
                  {project.publishedAt === null ? (
                    'No boards'
                  ) : (
                    <>
                      {'Published '}
                      <PublishTime time={project.publishedAt} />
                    </>
                  )}
                </span>
              </span>

              {project.mentionCount !== undefined && project.mentionCount > 0 && (
                <Badge className="tabular-nums" size="xs">
                  @{project.mentionCount}
                  <span className="sr-only">{' for you'}</span>
                </Badge>
              )}

              {project.openCommentCount > 0 && (
                <span className="flex shrink-0 items-center gap-1 text-xs font-medium tabular-nums">
                  <BoardIcon className="size-3.5" symbol="bubble.left" />
                  {project.openCommentCount}

                  <span className="sr-only">
                    {project.openCommentCount === 1 ? ' open comment' : ' open comments'}
                  </span>
                </span>
              )}

              <span className="flex size-4 shrink-0 items-center justify-center">
                {project.id === openProject.id && (
                  <>
                    <BoardIcon className="size-4" symbol="checkmark" />
                    <span className="sr-only">Open</span>
                  </>
                )}
              </span>
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
    </Command>
  );
}
