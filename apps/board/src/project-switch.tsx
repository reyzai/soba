import type { JSX } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import { Popover, PopoverContent, PopoverTrigger } from '@soba/ui/components/ui/popover';
import { cn } from '@soba/ui/lib/utils';
import { cva } from 'class-variance-authority';
import { useRef, useState } from 'react';

import { ProjectMenu } from './project-menu.tsx';
import { ProjectName } from './project-name.tsx';
import { ProjectTile } from './project-tile.tsx';
import { useProjects } from './projects-context.ts';

const projectSwitchVariants = cva(
  cn(
    'flex min-w-0 items-center outline-none hover:bg-hover focus-visible:ring-3 focus-visible:ring-ring aria-expanded:bg-hover',
    'text-paragraph-0-8125rem font-semibold select-none',
  ),
  {
    variants: {
      place: {
        path: '-mr-1 -ml-2 h-7 max-w-48 gap-1.5 rounded-full pr-1 pl-2 @max-4xl/header:mr-0 @max-4xl/header:pr-2',
        // The tile stands over the icons of the rows below it.
        sidebar: 'h-7 w-full gap-2 rounded-md pr-2 pl-row-start',
      },
    },
  },
);

const projectNameVariants = cva('', {
  // A narrow header has room for the tile alone. A screen reader still says the name.
  variants: { place: { path: '@max-4xl/header:sr-only', sidebar: '' } },
});

const projectChevronVariants = cva('size-4 text-muted-foreground', {
  variants: { place: { path: '@max-4xl/header:hidden', sidebar: '' } },
});

interface ProjectSwitchProps {
  readonly place: 'path' | 'sidebar';
}

export function ProjectSwitch({ place }: ProjectSwitchProps): JSX.Element | null {
  const context = useProjects();
  const list = useRef<HTMLDivElement>(null);
  const [isOpen, setIsOpen] = useState(false);

  if (context === null) {
    return null;
  }

  const { onOpen, openProject, projects, refresh, serverName } = context;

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
        className={projectSwitchVariants({ place })}
        title={`${openProject.name} (${openProject.id ?? ''}) on ${serverName}`}
      >
        <ProjectTile project={openProject} size="sm" />

        <span className="flex min-w-0 items-center gap-0.5">
          <ProjectName className={projectNameVariants({ place })} project={openProject} />
          <BoardIcon className={projectChevronVariants({ place })} symbol="chevron.down" />
        </span>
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
      </PopoverContent>
    </Popover>
  );
}
