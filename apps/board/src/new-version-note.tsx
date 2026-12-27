import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';

import { capsuleVariants } from './capsule-variants.ts';
import { useHasDraft } from './drafts.ts';
import { useTextEditing } from './open-text.ts';

// The server of a new version can say what this page cannot read. The page loads again only when the person
// asks for it.
export function NewVersionNote(): JSX.Element {
  const hasComment = useHasDraft();
  const hasText = useTextEditing(({ drafts }) => drafts.size > 0);

  return (
    <div className="pointer-events-auto flex flex-col items-start gap-3 rounded-lg border bg-card p-4 text-sm shadow-lg">
      <div className="flex flex-col gap-1">
        <p>Soba has a new version. Reload to go on.</p>

        {(hasComment || hasText) && (
          <p className="text-muted-foreground">You lose the text that you did not send.</p>
        )}
      </div>

      <Button
        className={capsuleVariants({ variant: 'filled' })}
        size="sm"
        onClick={() => {
          location.reload();
        }}
      >
        Reload
      </Button>
    </div>
  );
}
