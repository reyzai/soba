import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { CopyButton } from '@soba/ui/components/ui/copy-button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';

import { AGENTS } from './agent-names.ts';
import { AgentRow } from './agent-row.tsx';
import { canRunAgents, openAgentAccess } from './agent-run-requests.ts';
import { readAgentNames, readServerCommand } from './agents.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { SettingGroup } from './setting-group.tsx';
import { useAgents } from './use-agents.ts';
import { useRunProject } from './use-run-project.ts';

export function AgentsPane(): JSX.Element {
  const { refresh, states } = useAgents();
  const known = readAgentNames();
  const rows = AGENTS.filter(({ agent }) => known.has(agent));
  const serverCommand = readServerCommand() ?? '';
  const project = useRunProject();

  return (
    <>
      <p className="px-3 text-sm text-muted-foreground">
        Let your agent read your boards and answer comments.
      </p>

      <SettingGroup title="MCP server and skill">
        {rows.map(({ agent, name }) => (
          <AgentRow
            agent={agent}
            key={agent}
            name={name}
            state={states && states[agent]}
            onChange={refresh}
          />
        ))}
      </SettingGroup>

      {canRunAgents() && (
        <SettingGroup title="When you mention an agent">
          <Field className="has-[>[data-slot=field-content]]:items-center" orientation="horizontal">
            <FieldContent>
              <FieldTitle>Internet and MCP servers</FieldTitle>
              <FieldDescription>Your choice for this project</FieldDescription>
            </FieldContent>

            <Button
              aria-label="Change internet and MCP servers"
              className={capsuleVariants({ variant: 'raised' })}
              size="sm"
              variant="outline"
              onClick={() => {
                openAgentAccess(project);
              }}
            >
              Change…
            </Button>
          </Field>
        </SettingGroup>
      )}

      {states?.hasNode === false && (
        <p className="px-3 text-sm text-muted-foreground">
          Soba needs Node.js 26 or newer, and did not find it.
        </p>
      )}

      <SettingGroup title="Another agent">
        <Field className="has-[>[data-slot=field-content]]:items-center" orientation="horizontal">
          <FieldContent className="min-w-0">
            <FieldTitle className="max-w-full">
              <code className="truncate font-mono select-text">{serverCommand}</code>
            </FieldTitle>

            <FieldDescription>Add this command as an MCP server.</FieldDescription>
          </FieldContent>

          <CopyButton
            copiedLabel="Copied"
            label="Copy the command"
            size="icon-sm"
            value={serverCommand}
          />
        </Field>
      </SettingGroup>
    </>
  );
}
