import type { Agent, AgentState } from '@soba/desktop/shell';
import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { startTransition, useState } from 'react';

import { installPlugin, removePlugin } from './agents.ts';
import { capsuleVariants } from './capsule-variants.ts';

type Change = 'install' | 'remove';

interface AgentRowProps {
  readonly agent: Agent;
  readonly name: string;
  readonly onChange: () => Promise<void>;
  // Undefined until the app answers. Null in an app of an earlier version, which asks the person before it tells.
  readonly state: AgentState | null | undefined;
}

interface RowAction {
  // Nothing for a press that only asks the agent again.
  readonly change: Change | null;
  readonly label: string;
}

const RETRY = 'Try again';

const FAILURES: Readonly<Record<Change, string>> = {
  install: 'Install failed',
  remove: 'Removal failed',
};

const INSTALL: RowAction = { change: 'install', label: 'Install' };

const ACTIONS: Readonly<Partial<Record<AgentState, RowAction>>> = {
  disabled: { change: 'remove', label: 'Remove' },
  failing: { change: null, label: RETRY },
  installed: { change: 'remove', label: 'Remove' },
  notInstalled: INSTALL,
  outdated: { change: 'install', label: 'Update' },
  partlyRemoved: { change: 'remove', label: RETRY },
};

const DESCRIPTIONS: Readonly<Record<AgentState, string>> = {
  disabled: 'Turned off',
  failing: 'No answer',
  installed: 'Installed',
  installedByOther: 'Installed outside this app',
  notFound: 'Not found on this Mac',
  notInstalled: 'Not installed',
  outdated: 'Update available',
  partlyRemoved: FAILURES.remove,
  tooOld: 'Update Udon first',
};

function findAction(state: AgentState | null | undefined): RowAction | undefined {
  if (state === undefined) {
    return undefined;
  }

  return state === null ? INSTALL : ACTIONS[state];
}

function describe(state: AgentState | null | undefined): string {
  if (state === undefined) {
    return 'Checking…';
  }

  return state === null ? 'Not known yet' : DESCRIPTIONS[state];
}

async function changePlugin(change: Change, agent: Agent): Promise<boolean> {
  return change === 'install' ? installPlugin(agent) : removePlugin(agent);
}

export function AgentRow({ agent, name, onChange, state }: AgentRowProps): JSX.Element {
  // `useTransition` would keep each row waiting until the last agent answered.
  const [isPending, setIsPending] = useState(false);
  const [failedChange, setFailedChange] = useState<Change | null>(null);
  const [wasPressed, setWasPressed] = useState(false);
  const action = findAction(state);

  // A later answer of the app can show that the change took place after all.
  const hasFailed = failedChange !== null && failedChange === action?.change;
  // The state is what counts in the row of an installed plugin.
  const isQuiet = state === 'installed' || state === 'disabled';
  const label = hasFailed ? RETRY : action?.label;

  function runAction({ change }: RowAction): void {
    setFailedChange(null);
    setIsPending(true);
    setWasPressed(true);

    startTransition(async () => {
      const hasWorked = change === null || (await changePlugin(change, agent));

      await onChange();
      setFailedChange(hasWorked ? null : change);
      setIsPending(false);
    });
  }

  return (
    <Field className="has-[>[data-slot=field-content]]:items-center" orientation="horizontal">
      <FieldContent>
        <FieldTitle>{name}</FieldTitle>

        {hasFailed ? (
          <FieldDescription role="alert">{FAILURES[failedChange]}</FieldDescription>
        ) : (
          // A press gets a spoken answer. The other changes of the text have no press.
          <FieldDescription role={wasPressed ? 'status' : undefined}>
            {describe(state)}
          </FieldDescription>
        )}
      </FieldContent>

      {action !== undefined && (
        <Button
          aria-label={`${label} ${name}`}
          className={capsuleVariants({ variant: isQuiet ? 'plain' : 'raised' })}
          disabled={isPending}
          focusableWhenDisabled
          size="sm"
          variant={isQuiet ? 'ghost' : 'outline'}
          onClick={() => {
            runAction(action);
          }}
        >
          {isPending && <Spinner className="size-3.5" />}
          {label}
        </Button>
      )}
    </Field>
  );
}
