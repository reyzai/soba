import type { JSX } from 'react';

import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@soba/ui/components/ui/alert-dialog';
import { Button } from '@soba/ui/components/ui/button';
import { useState } from 'react';

import type { Project } from './projects-context.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { DestructiveFooter } from './destructive-footer.tsx';
import { ProjectName } from './project-name.tsx';
import { removeProject } from './projects.ts';
import { usePendingAction } from './use-pending-action.ts';

const TRIGGER = <Button className={capsuleVariants()} size="sm" variant="outline" />;

interface RemoveProjectDialogProps {
  readonly project: Project;
  readonly serverName: string;
}

export function RemoveProjectDialog(props: RemoveProjectDialogProps): JSX.Element {
  const { project, serverName } = props;
  const [error, setError] = useState<string | null>(null);
  const [isPending, startRemoval] = usePendingAction();

  function confirmRemoval(): void {
    startRemoval(async () => {
      const failure = await removeProject(project.id ?? '');

      if (failure === null) {
        // Without a name in the address, a project opens that the server still has.
        location.assign(location.pathname);
      } else {
        setError(failure.error);
      }
    });
  }

  return (
    <AlertDialog
      onOpenChange={() => {
        setError(null);
      }}
    >
      <AlertDialogTrigger render={TRIGGER}>Remove project…</AlertDialogTrigger>

      <AlertDialogContent size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>
            Remove “<ProjectName project={project} />
            ”?
          </AlertDialogTitle>

          <AlertDialogDescription>
            It goes away for everybody on {serverName}. You can’t undo this.
          </AlertDialogDescription>

          <p className="pt-2 text-sm text-destructive empty:hidden" role="alert">
            {error}
          </p>
        </AlertDialogHeader>

        <DestructiveFooter
          action="Remove project"
          isPending={isPending}
          onConfirm={confirmRemoval}
        />
      </AlertDialogContent>
    </AlertDialog>
  );
}
