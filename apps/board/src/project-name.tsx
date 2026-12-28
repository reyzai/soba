import type { JSX } from 'react';

import { cn } from '@soba/ui/lib/utils';

import type { Project } from './projects-context.ts';

interface ProjectNameProps {
  readonly className?: string;
  readonly project: Pick<Project, 'hasNamesake' | 'id' | 'name'>;
}

// A name in a script from right to left turns no text beside it.
export function ProjectName({ className, project }: ProjectNameProps): JSX.Element {
  return (
    <span className={cn('truncate', className)}>
      <bdi>{project.name}</bdi>

      {project.hasNamesake && (
        <span className="font-normal text-muted-foreground"> {project.id}</span>
      )}
    </span>
  );
}
