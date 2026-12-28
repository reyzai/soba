import type { JSX } from 'react';

import { Popover, PopoverContent, PopoverTrigger } from '@soba/ui/components/ui/popover';
import { useRef, useState } from 'react';

import type { OpenProject } from './open-project.ts';
import type { SwitchPlace } from './project-switch-variants.ts';
import type { ProjectsContextValue } from './projects-context.ts';

import { AddProjectButton } from './add-project-button.tsx';
import { toSwitchLabel, toSwitchTooltip } from './describe-open-project.ts';
import { showDialog } from './open-dialog.ts';
import { OpenProjectLabel } from './open-project-label.tsx';
import { ProjectMenu } from './project-menu.tsx';
import { projectSwitchVariants } from './project-switch-variants.ts';
import { hasServerMenu } from './server-menu.ts';
import { ServersButton } from './servers-button.tsx';

interface ProjectMenuButtonProps {
  readonly context: ProjectsContextValue;
  readonly open: OpenProject;
  readonly place: SwitchPlace;
}

// The menu of the projects. Its last rows add a project, and lead to the servers.
export function ProjectMenuButton({ context, open, place }: ProjectMenuButtonProps): JSX.Element {
  const { onOpen, openProject, projects, refresh, serverName } = context;
  const list = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  return (
    <Popover
      open={isOpen}
      onOpenChange={(willOpen) => {
        setIsOpen(willOpen);

        if (willOpen) {
          refresh();
        }
      }}
    >
      <PopoverTrigger
        aria-label={toSwitchLabel(open)}
        className={projectSwitchVariants({ isButton: true, place })}
        title={toSwitchTooltip(open)}
      >
        <OpenProjectLabel hasMenu open={open} place={place} />
      </PopoverTrigger>

      <PopoverContent
        align="start"
        aria-label="Projects"
        className="w-80 gap-0 p-0"
        initialFocus={() => list.current}
      >
        <ProjectMenu
          listRef={list}
          openProject={openProject}
          projects={projects}
          serverName={serverName}
          onPick={(project) => {
            setIsOpen(false);
            onOpen(project);
          }}
        />

        <div className="flex flex-col border-t p-2">
          <AddProjectButton
            onPress={() => {
              setIsOpen(false);
              showDialog('add-project');
            }}
          />

          {hasServerMenu() && <ServersButton />}
        </div>
      </PopoverContent>
    </Popover>
  );
}
