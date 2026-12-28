import type { JSX } from 'react';

import { isAgentName } from './mention-options.ts';
import { useTeam } from './team.ts';

interface MentionMissProps {
  readonly query: string;
}

// The list when the typed name finds nobody.
export function MentionMiss({ query }: MentionMissProps): JSX.Element {
  const isInBrowser = useTeam(({ agents }) => agents === null);

  const [title, text] =
    isInBrowser && isAgentName(query)
      ? ['Agents work only in the Mac app.', 'Open this board in Soba to mention yours.']
      : [
          `Nobody here is called “${query}”.`,
          'People show here after they open this project once.',
        ];

  return (
    <div className="px-3 py-2">
      <p className="wrap-anywhere">{title}</p>
      <p className="text-xs text-muted-foreground">{text}</p>
    </div>
  );
}
