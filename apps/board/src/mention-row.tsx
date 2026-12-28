import type { JSX } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@soba/ui/components/ui/avatar';
import { BoardIcon } from '@soba/ui/components/ui/board-icon';

import type { MentionOption } from './mention-options.ts';

import { AgentIcon } from './agent-icon.tsx';

interface MentionRowProps {
  readonly option: MentionOption;
}

export function MentionRow({ option: { choice } }: MentionRowProps): JSX.Element {
  if (choice.kind === 'agent') {
    return (
      <>
        <AgentIcon />

        <span className="flex min-w-0 flex-col">
          {choice.name}

          {choice.isTooOld && (
            <span className="text-xs text-muted-foreground">Update {choice.name} first</span>
          )}
        </span>
      </>
    );
  }

  if (choice.kind === 'setup') {
    return (
      <>
        <span className="flex size-6 shrink-0 items-center justify-center rounded-md bg-muted">
          <BoardIcon className="size-3.5" symbol="plus" />
        </span>

        <span>Set Up an Agent…</span>
      </>
    );
  }

  const { email, id, name, photo } = choice.person;

  return (
    <>
      <Avatar size="sm">
        <AvatarFallback name={name} seed={id} />
        {photo !== undefined && <AvatarImage alt="" src={photo} />}
      </Avatar>

      <span className="flex min-w-0 flex-col">
        <span className="line-clamp-2 wrap-anywhere">{name}</span>

        {email !== undefined && (
          <span className="truncate text-xs text-muted-foreground">{email}</span>
        )}
      </span>
    </>
  );
}
