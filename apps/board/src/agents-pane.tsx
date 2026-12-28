import type { JSX } from 'react';

import { CopyButton } from '@soba/ui/components/ui/copy-button';
import { Field, FieldContent, FieldDescription, FieldTitle } from '@soba/ui/components/ui/field';

import { AgentRow } from './agent-row.tsx';
import { readServerCommand } from './agents.ts';
import { SettingGroup } from './setting-group.tsx';
import { useAgents } from './use-agents.ts';

export function AgentsPane(): JSX.Element {
  const { refresh, states } = useAgents();
  const serverCommand = readServerCommand() ?? '';

  return (
    <>
      <p className="px-3 text-sm text-muted-foreground">
        Let your agent read your boards and answer comments.
      </p>

      <SettingGroup title="MCP server and skill">
        <AgentRow
          agent="claudeCode"
          name="Claude Code"
          state={states && states.claudeCode}
          onChange={refresh}
        />

        <AgentRow agent="codex" name="Codex" state={states && states.codex} onChange={refresh} />
      </SettingGroup>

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
