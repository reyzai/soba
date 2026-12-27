import type { JSX } from 'react';

import { Avatar, AvatarFallback, AvatarImage } from '@soba/ui/components/ui/avatar';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@soba/ui/components/ui/dropdown-menu';
import { cn } from '@soba/ui/lib/utils';
import { useState } from 'react';

import type { Participant } from './room-state.ts';

import { capsuleVariants } from './capsule-variants.ts';
import { describePlace } from './describe-place.ts';
import { toPersonStyle } from './person-color.ts';
import { findLeader } from './room-state.ts';
import { room, useRoom } from './room.ts';

interface MorePeopleProps {
  // Everyone but this person.
  readonly others: readonly Participant[];
  // The ones whose faces have no room in the header.
  readonly people: readonly Participant[];
}

// While the menu is open, it keeps its people and their order, so no row moves under the pointer.
export function MorePeople({ others, people }: MorePeopleProps): JSX.Element | null {
  const leader = useRoom(findLeader);
  const [openPeople, setOpenPeople] = useState<readonly Participant[]>();
  const listedPeople = openPeople ?? people;

  if (listedPeople.length === 0) {
    return null;
  }

  return (
    <li className="flex">
      <DropdownMenu
        onOpenChange={(isOpen) => {
          setOpenPeople(isOpen ? people : undefined);
        }}
      >
        <DropdownMenuTrigger
          aria-label={`${listedPeople.length} more people`}
          className={cn(
            capsuleVariants(),
            'flex h-7 min-w-7 items-center justify-center px-1 text-xs tabular-nums outline-none focus-visible:ring-3 focus-visible:ring-ring forced-colors:border',
          )}
        >
          {`+${listedPeople.length}`}
        </DropdownMenuTrigger>

        <DropdownMenuContent align="end">
          <DropdownMenuRadioGroup value={leader?.personId ?? null}>
            {listedPeople.map((listed) => {
              const current = others.find(({ personId }) => personId === listed.personId);
              const { color, name, personId, photo } = current ?? listed;

              return (
                <DropdownMenuRadioItem
                  closeOnClick
                  disabled={current === undefined}
                  key={personId}
                  value={personId}
                  onClick={() => {
                    if (current !== undefined) {
                      room.follow(current.id);
                    }
                  }}
                >
                  <Avatar className="ring-2 ring-(--person)" size="sm" style={toPersonStyle(color)}>
                    <AvatarFallback name={name} seed={personId} />
                    {photo !== undefined && <AvatarImage alt="" src={photo} />}
                  </Avatar>

                  <span className="flex flex-col">
                    <span className="font-medium">{name}</span>

                    <span className="text-xs text-muted-foreground">
                      {current === undefined ? 'Left the board' : describePlace(current)}
                    </span>
                  </span>
                </DropdownMenuRadioItem>
              );
            })}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}
