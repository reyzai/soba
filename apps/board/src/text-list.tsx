import type { JSX } from 'react';

import { useRef } from 'react';

import type { TextEdit } from '#server/text-edit.ts';

import { config } from './config.ts';
import { isInPullRequest } from './describe-edit.ts';
import { TextListItem } from './text-list-item.tsx';

interface TextListProps {
  readonly edits: readonly TextEdit[];
}

// Each new text of the board, and what happens to it next.
export function TextList({ edits }: TextListProps): JSX.Element {
  const list = useRef<HTMLDivElement>(null);
  const newEdits = edits.filter(({ publication }) => publication === null);
  const pullRequestEdits = edits.filter((edit) => isInPullRequest(edit));

  const waitingEdits = edits.filter((edit) => edit.publication !== null && !isInPullRequest(edit));

  const groups = [
    { edits: newEdits, note: 'Everybody on this board sees them.', title: 'New' },
    {
      edits: waitingEdits,
      note: `They wait for “${config.commands.texts}”.`,
      title: 'Published',
    },
    {
      edits: pullRequestEdits,
      note: 'They wait for the review of the code.',
      title: 'In a pull request',
    },
  ].filter((group) => group.edits.length > 0);

  return (
    <div
      className="flex max-h-112 flex-col gap-4 overflow-y-auto p-4 outline-none"
      ref={list}
      tabIndex={-1}
    >
      {groups.map((group) => (
        <section className="flex flex-col gap-2" key={group.title}>
          <header className="flex items-baseline gap-2">
            <h2 className="font-medium">{group.title}</h2>
            <p className="text-xs text-muted-foreground">{group.note}</p>
          </header>

          <ul className="flex flex-col divide-y">
            {group.edits.map((edit) => (
              <TextListItem
                edit={edit}
                key={edit.id}
                onDrop={() => {
                  list.current?.focus();
                }}
              />
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
