import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { DialogDescription, DialogTitle } from '@soba/ui/components/ui/dialog';

import type { Project } from './projects-context.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { ProjectTile } from './project-tile.tsx';
import { PublishTime } from './publish-time.tsx';
import { useFocusOnMount } from './use-focus-on-mount.ts';

interface NewProjectArrivalProps {
  readonly onClose: () => void;
  readonly onOpen: () => void;
  readonly project: Project;
  readonly serverName: string;
}

export function NewProjectArrival(props: NewProjectArrivalProps): JSX.Element {
  const { onClose, onOpen, project, serverName } = props;

  const openButton = useFocusOnMount();

  return (
    <output className="flex flex-col gap-4 p-5">
      <div>
        <DialogTitle>The first board is here</DialogTitle>

        <DialogDescription>
          Everybody on <bdi>{serverName}</bdi> can open it now.
        </DialogDescription>
      </div>

      <div className="flex items-center gap-2.5 rounded-xl bg-raised px-3 py-2.5 shadow-raised">
        <ProjectTile project={project} />

        <p className="flex min-w-0 flex-col">
          <bdi className="truncate font-medium">{project.name}</bdi>

          <span className="text-xs text-muted-foreground">
            {'Published '}
            <PublishTime time={project.publishedAt ?? ''} />
          </span>
        </p>
      </div>

      <div className="flex justify-end gap-2">
        <Button className={capsuleVariants()} variant="outline" onClick={onClose}>
          Not Now
        </Button>

        <Button
          className={capsuleVariants({ variant: 'filled' })}
          ref={openButton}
          onClick={onOpen}
        >
          Open Project
        </Button>
      </div>
    </output>
  );
}
