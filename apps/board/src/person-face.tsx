import type { JSX } from 'react';

import { Tooltip, TooltipContent, TooltipTrigger } from '@soba/ui/components/ui/tooltip';

import type { Participant } from './room-state.ts';

import { describePlace } from './describe-place.ts';
import { PersonAvatar } from './person-avatar.tsx';
import { toPersonStyle } from './person-color.ts';
import { room } from './room.ts';

interface PersonFaceProps {
  readonly isFollowed: boolean;
  readonly person: Participant;
}

export function PersonFace({ isFollowed, person }: PersonFaceProps): JSX.Element {
  const { color, id, name } = person;

  return (
    <Tooltip>
      <TooltipTrigger
        aria-label={`Follow ${name}`}
        aria-pressed={isFollowed}
        className="rounded-full outline-none focus-visible:ring-3 focus-visible:ring-ring"
        style={toPersonStyle(color)}
        onClick={() => {
          room.follow(id);
        }}
      >
        <PersonAvatar person={person} />
      </TooltipTrigger>

      <TooltipContent side="bottom">
        <span className="flex flex-col">
          <span className="font-medium">{name}</span>
          <span className="opacity-70">{describePlace(person)}</span>
        </span>
      </TooltipContent>
    </Tooltip>
  );
}
