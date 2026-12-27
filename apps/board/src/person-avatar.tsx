import type { JSX } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@soba/ui/components/ui/avatar';

import type { Participant } from './room-state.ts';

interface PersonAvatarProps {
  readonly person: Participant;
}

// `--person` of a parent is the colour of the ring.
export function PersonAvatar({ person }: PersonAvatarProps): JSX.Element {
  const { name, personId, photo } = person;

  return (
    <Avatar className="size-7 ring-2 ring-(--person)">
      <AvatarFallback name={name} seed={personId} />
      {photo !== undefined && <AvatarImage alt="" src={photo} />}
    </Avatar>
  );
}
