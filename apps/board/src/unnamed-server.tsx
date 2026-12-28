import type { JSX } from 'react';

import { Button, buttonVariants } from '@soba/ui/components/ui/button';
import { DialogDescription, DialogTitle } from '@soba/ui/components/ui/dialog';
import { cn } from '@soba/ui/lib/utils';

import { capsuleVariants } from './capsule-variants.ts';
import { useFocusOnMount } from './use-focus-on-mount.ts';

const GUIDE =
  'https://github.com/reyzai/soba/blob/main/apps/board/PACKAGE.md#a-server-that-has-boards-already';

interface UnnamedServerProps {
  // Undefined for a project without a board.
  readonly firstProjectName: string | undefined;
  readonly onClose: () => void;
  readonly serverName: string;
}

// The server refuses a second project until its first one has an ID.
export function UnnamedServer(props: UnnamedServerProps): JSX.Element {
  const { firstProjectName, onClose, serverName } = props;

  const stepsLink = useFocusOnMount<HTMLAnchorElement>();

  return (
    <div className="flex flex-col gap-5 p-5">
      <div className="flex flex-col gap-1">
        <DialogTitle>
          <bdi>{serverName}</bdi> takes one project for now
        </DialogTitle>

        <DialogDescription>
          Its first project
          {firstProjectName !== undefined && (
            <>
              , <bdi>{firstProjectName}</bdi>,
            </>
          )}{' '}
          needs an ID before a second one can come. The person who looks after the server adds it
          once. No board or comment changes.
        </DialogDescription>
      </div>

      <div className="flex justify-end gap-2">
        <Button className={capsuleVariants()} variant="outline" onClick={onClose}>
          Close
        </Button>

        <a
          className={cn(buttonVariants(), capsuleVariants({ variant: 'filled' }))}
          href={GUIDE}
          ref={stepsLink}
          rel="noreferrer"
          target="_blank"
        >
          Show the Steps
        </a>
      </div>
    </div>
  );
}
