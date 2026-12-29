import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { useCopyToClipboard } from '@soba/ui/hooks/use-copy-to-clipboard';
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
  const { answer, button, detail, icon, id, isMine, quietButton, title } = run;
  const { copyToClipboard, isCopied } = useCopyToClipboard();
  const project = useRunProject();

  // Within the press, because the app asks for one. The next list of the runs says what became of it.
  async function pressButton(action: NonNullable<ThreadRun['button']>['action']): Promise<void> {
    if (action === 'openAccess') {
      openAgentAccess(project);
    } else if (action === 'copyAnswer') {
      await copyToClipboard(answer ?? '');
    } else {
      await changeRun(id, action);
    }
  }

  return (
    <div className="flex min-h-6 flex-wrap items-center justify-end gap-2 text-xs">
      {/* Two buttons take a row of their own in a narrow thread. */}
      <output className="flex min-w-0 grow basis-40 gap-2">
        {/* It stands in the column of the avatars. */}
        <span className="flex h-4 w-6 shrink-0 items-center justify-center text-muted-foreground">
          <RunIcon className="size-3.5" icon={icon} />
        </span>

        <span className="min-w-0 wrap-anywhere">
          <span className={isMine ? 'font-medium' : 'text-muted-foreground'}>{title}</span>
          {detail !== null && <span className="block text-muted-foreground">{detail}</span>}
        </span>
      </output>

      <span className="flex gap-2 empty:hidden">
        {quietButton !== null && (
          <Button
            className={capsuleVariants({ variant: 'plain' })}
            size="xs"
            variant="ghost"
            onClick={() => {
              startTransition(async () => pressButton(quietButton.action));
            }}
          >
            {quietButton.label}
          </Button>
        )}

        {button !== null && (
          <Button
            className={capsuleVariants()}
            size="xs"
            variant="outline"
            onClick={() => {
              startTransition(async () => pressButton(button.action));
            }}
          >
            {isCopied ? 'Copied' : button.label}
          </Button>
        )}
      </span>
    </div>
  );
}
