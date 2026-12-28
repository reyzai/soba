import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { CopyButton } from '@soba/ui/components/ui/copy-button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';

import { AgentRow } from './agent-row.tsx';
import { readServerCommand } from './agents.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { openAgentAccess } from './run-control.ts';
import { SettingGroup } from './setting-group.tsx';
import { useAgents } from './use-agents.ts';

export function AgentsPane(): JSX.Element {
  const { refresh, states } = useAgents();
  const serverCommand = readServerCommand() ?? '';

  return (
    <>
      <p className="px-3 text-sm text-muted-foreground">
        An agent with Soba can read your boards, take pictures of a page and answer comments.
      </p>

      <SettingGroup title="MCP server and skill">
        <AgentRow
          agent="claudeCode"
          name="Claude Code"
          state={states === null ? 'hidden' : states?.claudeCode}
          onChange={refresh}
        />

        <AgentRow
          agent="codex"
          name="Codex"
          state={states === null ? 'hidden' : states?.codex}
          onChange={refresh}
        />
      </SettingGroup>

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
            onClick={openAgentAccess}
          >
            Change…
          </Button>
        </Field>
      </SettingGroup>

      {states?.hasNode === false && (
        <p className="px-3 text-sm text-muted-foreground">
          Soba did not find Node.js 26 or newer. The MCP server needs it.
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
