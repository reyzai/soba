import type { Agent, AgentState } from '@soba/desktop/shell';
import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { useState, useTransition } from 'react';

import { installPlugin, removePlugin } from './agents.ts';
import { capsuleVariants } from './capsule-variants.ts';

// Hidden while this board may not see the agents.
type RowState = AgentState | 'hidden';

type Change = 'install' | 'remove';

interface AgentRowProps {
  readonly agent: Agent;
  readonly name: string;
  readonly onChange: () => Promise<void>;
  // Undefined until the app answers.
  readonly state: RowState | undefined;
}

interface RowAction {
  // Nothing for a press that only asks the agent again.
  readonly change: Change | null;
  readonly label: string;
}

const FAILURES: Readonly<Record<Change, string>> = {
  install: 'The install failed. Try again.',
  remove: 'The removal failed. Try again.',
};

const ACTIONS: Readonly<Partial<Record<RowState, RowAction>>> = {
  disabled: { change: 'remove', label: 'Remove' },
  failing: { change: null, label: 'Try again' },
  hidden: { change: 'install', label: 'Show…' },
  installed: { change: 'remove', label: 'Remove' },
  notInstalled: { change: 'install', label: 'Install' },
  outdated: { change: 'install', label: 'Update' },
  partlyRemoved: { change: 'remove', label: 'Remove' },
};

const DESCRIPTIONS: Readonly<Record<RowState, string>> = {
  disabled: 'Installed, but turned off.',
  failing: 'It did not answer.',
  hidden: 'Soba asks you first.',
  installed: 'Installed, ready in each new session.',
  installedByOther: 'Installed outside of this app.',
  notFound: 'Not found on this Mac.',
  notInstalled: 'Not installed.',
  outdated: 'An update is ready.',
  partlyRemoved: FAILURES.remove,
};

async function changePlugin(change: Change, agent: Agent): Promise<boolean> {
  return change === 'install' ? installPlugin(agent) : removePlugin(agent);
}

export function AgentRow({ agent, name, onChange, state }: AgentRowProps): JSX.Element {
  const [isPending, startChange] = useTransition();
  const [failedChange, setFailedChange] = useState<Change | null>(null);
  const [wasPressed, setWasPressed] = useState(false);
  const action = state === undefined ? undefined : ACTIONS[state];
  const description = state === undefined ? 'Checking…' : DESCRIPTIONS[state];

  // A later answer of the app can show that the change took place after all.
  const hasFailed = failedChange !== null && failedChange === action?.change;

  function runAction({ change }: RowAction): void {
    setFailedChange(null);
    setWasPressed(true);

    startChange(async () => {
      const hasWorked = change === null || (await changePlugin(change, agent));

      await onChange();
      setFailedChange(hasWorked ? null : change);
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
            {description}
          </FieldDescription>
        )}
      </FieldContent>

      {action !== undefined && (
        <Button
          aria-label={`${action.label} ${name}`}
          className={capsuleVariants()}
          disabled={isPending}
          focusableWhenDisabled
          size="sm"
          variant="outline"
          onClick={() => {
            runAction(action);
          }}
        >
          {isPending && <Spinner className="size-3.5" />}
          {action.label}
        </Button>
      )}
    </Field>
  );
}
