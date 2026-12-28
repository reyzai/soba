import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';

import type { AgentRun } from './agent-runs.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { describeMyRun, describeTeamRun } from './describe-run.ts';
import { openAgentAccess, requestRun } from './run-control.ts';
import { RunIcon } from './run-icon.tsx';
import { useTeam } from './team.ts';
import { useMyPersonId } from './use-my-person-id.ts';

interface AgentRunNoteProps {
  readonly run: AgentRun;
}

// Stands at the end of a thread until the answer of the agent comes.
export function AgentRunNote({ run }: AgentRunNoteProps): JSX.Element {
  const { id, owner, status } = run;
  const isOnThisMac = useTeam(({ agents }) => agents !== null);
  const isMine = useMyPersonId() === owner.id && isOnThisMac;

  const { button, detail, title } = isMine
    ? describeMyRun(run)
    : { button: null, detail: null, title: describeTeamRun(run) };

  return (
    <output className="flex min-h-6 items-center gap-2 text-xs">
      <span className="flex min-w-0 flex-1 gap-2">
        {/* It stands in the column of the avatars. */}
        <span className="flex h-4 w-6 shrink-0 items-center justify-center text-muted-foreground">
          <RunIcon className="size-3.5" status={status} />
        </span>

        <span className="min-w-0 wrap-anywhere">
          <span className={isMine ? 'font-medium' : 'text-muted-foreground'}>{title}</span>
          {detail !== null && <span className="block text-muted-foreground">{detail}</span>}
        </span>
      </span>

      {button !== null && (
        <Button
          className={capsuleVariants()}
          size="xs"
          variant="outline"
          onClick={() => {
            if (button.action === 'openAccess') {
              openAgentAccess();
            } else {
              requestRun({ action: button.action, runId: id });
            }
          }}
        >
          {button.label}
        </Button>
      )}
    </output>
  );
}
