import type { JSX } from 'react';

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@soba/ui/components/ui/alert-dialog';
import { Button } from '@soba/ui/components/ui/button';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { useState, useTransition } from 'react';

import type { Project } from './projects-context.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { ProjectName } from './project-name.tsx';
import { removeProject } from './projects.ts';

const TRIGGER = <Button className={capsuleVariants()} size="sm" variant="outline" />;

interface RemoveProjectDialogProps {
  readonly project: Project;
  readonly serverName: string;
}

export function RemoveProjectDialog(props: RemoveProjectDialogProps): JSX.Element {
  const { project, serverName } = props;
  const [error, setError] = useState<string | null>(null);
  const [isPending, startRemoval] = useTransition();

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

        <AlertDialogFooter>
          <AlertDialogCancel className={capsuleVariants()}>Cancel</AlertDialogCancel>

          <AlertDialogAction
            className={capsuleVariants({ variant: 'filled' })}
            disabled={isPending}
            focusableWhenDisabled
            onClick={() => {
              startRemoval(async () => {
                const failure = await removeProject(project.id ?? '');

                if (failure === null) {
                  // Without a name in the address, a project opens that the server still has.
                  location.assign(location.pathname);
                } else {
                  setError(failure.error);
                }
              });
            }}
            variant="destructive"
          >
            {isPending && <Spinner aria-hidden />}
            Remove project
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
