import type { JSX } from 'react';

import { canRunAgents } from './agent-run-requests.ts';
import { isDesktopApp } from './is-desktop-app.ts';
import { isAgentName } from './mention-options.ts';
import { PEOPLE_FAILED, PEOPLE_LOADING } from './people-texts.ts';
import { useProjectPeople } from './project-people.ts';
import { useRunAgents } from './run-agents.ts';

type MissText = readonly [title: string, text: string | null];

interface MentionMissProps {
  // A change of a comment starts no agent.
  readonly isEdit: boolean;
  readonly query: string;
}

function describeAgentMiss(isEdit: boolean, hasAgents: boolean): MissText {
  if (!canRunAgents()) {
    return isDesktopApp()
      ? ['This version of Soba starts no agents.', 'Update Soba to mention yours.']
      : ['Agents work only in the Mac app.', 'Open this board in Soba to mention yours.'];
  }

  if (isEdit) {
    return ['An edit starts no agent.', 'Mention it in a reply.'];
  }

  return hasAgents
    ? ['Soba did not find this agent on your Mac.', 'Settings > Agents shows the ones it knows.']
    : ['Looking for your agents…', null];
}

// The list when the typed name finds nobody.
export function MentionMiss({ isEdit, query }: MentionMissProps): JSX.Element {
  const hasAgents = useRunAgents() !== null;
  const { people, status } = useProjectPeople();

  function describeMiss(): MissText {
    if (isAgentName(query)) {
      return describeAgentMiss(isEdit, hasAgents);
    }

    if (people === null) {
      return [status === 'failed' ? PEOPLE_FAILED : PEOPLE_LOADING, null];
    }

    return [
      `Nobody here is called “${query}”.`,
      'People show here after they open this project once.',
    ];
  }

  const [title, text] = describeMiss();

  return (
    <output className="block px-3 py-2">
      <span className="block wrap-anywhere">{title}</span>
      {text !== null && <span className="block text-xs text-muted-foreground">{text}</span>}
    </output>
  );
}
