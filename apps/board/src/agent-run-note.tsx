import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { startTransition } from 'react';

import type { ThreadRun } from './describe-run.ts';

import { changeRun, openAgentAccess } from './agent-run-requests.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { RunIcon } from './run-icon.tsx';
import { useRunProject } from './use-run-project.ts';

interface AgentRunNoteProps {
  readonly run: ThreadRun;
}

// Stands at the end of a thread until the answer of the agent comes.
export function AgentRunNote({ run }: AgentRunNoteProps): JSX.Element {
  const { button, detail, icon, id, isMine, title } = run;
  const project = useRunProject();

  // Within the press, because the app asks for one. The next list of the runs says what became of it.
  async function pressButton(action: NonNullable<ThreadRun['button']>['action']): Promise<void> {
    if (action === 'openAccess') {
      openAgentAccess(project);
    } else {
      await changeRun(id, action);
    }
  }

  return (
    <div className="flex min-h-6 items-center gap-2 text-xs">
      <output className="flex min-w-0 flex-1 gap-2">
        {/* It stands in the column of the avatars. */}
        <span className="flex h-4 w-6 shrink-0 items-center justify-center text-muted-foreground">
          <RunIcon className="size-3.5" icon={icon} />
        </span>

        <span className="min-w-0 wrap-anywhere">
          <span className={isMine ? 'font-medium' : 'text-muted-foreground'}>{title}</span>
          {detail !== null && <span className="block text-muted-foreground">{detail}</span>}
        </span>
      </output>

      {button !== null && (
        <Button
          className={capsuleVariants()}
          size="xs"
          variant="outline"
          onClick={() => {
            startTransition(async () => pressButton(button.action));
          }}
        >
          {button.label}
        </Button>
      )}
    </div>
  );
}
