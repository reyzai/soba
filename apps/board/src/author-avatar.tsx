import type { JSX } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@soba/ui/components/ui/avatar';

import type { Author } from '#server/thread.ts';

import { AgentIcon } from './agent-icon.tsx';
import { readAuthorName } from './board-thread.ts';

interface AuthorAvatarProps {
  readonly author: Author;
}

export function AuthorAvatar({ author }: AuthorAvatarProps): JSX.Element {
  if (author.kind === 'person' && author.isAgent) {
    return <AgentIcon />;
  }

  const photo = author.kind === 'ci' ? undefined : author.photo;

  return (
    <Avatar size="sm">
      <AvatarFallback
        name={readAuthorName(author)}
        seed={author.kind === 'ci' ? author.kind : author.id}
      />

      {photo !== undefined && <AvatarImage alt="" src={photo} />}
    </Avatar>
  );
}
