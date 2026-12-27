import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import { Spinner } from '@soba/ui/components/ui/spinner';
import { cn } from '@soba/ui/lib/utils';

import type { Connection, Participant } from './room-state.ts';

import { AccountMenu } from './account-menu.tsx';
import { capsuleVariants } from './capsule-variants.ts';
import { InviteButton } from './invite-button.tsx';
import { isDesktopApp } from './is-desktop-app.ts';
import { MorePeople } from './more-people.tsx';
import { PersonFace } from './person-face.tsx';
import { findLeader, findMe } from './room-state.ts';
import { useRoom } from './room.ts';
import { requestSignIn, useSessionRenewal } from './session-renewal.ts';

const CONNECTION_TEXT: Readonly<Record<Connection, string | null>> = {
  alone: null,
  deleted: 'This board was deleted',
  open: null,
  // The page says it with a button.
  outdated: null,
  reconnecting: 'Reconnecting',
  'signed-out': 'Signed out. Reload the page',
};

const RENEWAL_TEXT = {
  failed: 'The sign-in did not finish',
  idle: 'Signed out',
  refused: 'This account has no access',
  waiting: 'Continue in your browser',
} as const;

// More faces would push the controls of the header to a second row.
const MAX_OTHER_FACES = 3;

// One person with two tabs has one face. The tab that they used last stands for them.
function toFaces(participants: readonly Participant[]): readonly Participant[] {
  const faces = new Map(participants.map((participant) => [participant.personId, participant]));

  return [...faces.values()].toSorted((one, other) => one.name.localeCompare(other.name));
}

// The people on this board. A press on a face follows that person, and the own face opens a menu.
export function PeopleFaces(): JSX.Element {
  const connection = useRoom((state) => state.connection);
  const leader = useRoom(findLeader);
  const me = useRoom(findMe);
  const participants = useRoom((state) => state.participants);
  const faces = toFaces(participants);
  const others = faces.filter(({ personId }) => personId !== me?.personId);
  const myFace = faces.find(({ personId }) => personId === me?.personId);

  const renewal = useSessionRenewal();

  // The Mac app gives the open board another session. A browser signs in at a load.
  const canRenew = connection === 'signed-out' && isDesktopApp();
  const text = canRenew ? RENEWAL_TEXT[renewal] : CONNECTION_TEXT[connection];
  const isEmpty = faces.length === 0 && text === null;

  return (
    // Without a person the text for screen readers stays, and it takes no room in the header.
    <div className={cn('flex items-center gap-2', { absolute: isEmpty })}>
      <output className="flex items-center gap-1.5 text-sm text-muted-foreground">
        {connection === 'reconnecting' && <Spinner aria-hidden className="size-3.5" />}
        {text}
      </output>

      {canRenew && (
        <Button
          className={capsuleVariants({ variant: 'filled' })}
          onClick={requestSignIn}
          size="sm"
        >
          Sign in
        </Button>
      )}

      {faces.length > 0 && (
        <ul aria-label="People on this board" className="flex items-center *:not-first:-ml-0.5">
          {others.slice(0, MAX_OTHER_FACES).map((person) => (
            <li className="flex" key={person.personId}>
              <PersonFace isFollowed={person.personId === leader?.personId} person={person} />
            </li>
          ))}

          <MorePeople others={others} people={others.slice(MAX_OTHER_FACES)} />

          {myFace !== undefined && (
            <li className="flex">
              <AccountMenu person={myFace} />
            </li>
          )}
        </ul>
      )}

      {faces.length > 1 && <InviteButton />}
    </div>
  );
}
