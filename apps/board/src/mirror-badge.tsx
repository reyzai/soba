import type { JSX } from 'react';

import { Badge } from '@soba/ui/components/ui/badge';

import { findLeader } from './room-state.ts';
import { useRoom } from './room.ts';

// Says whose page the card shows in place of the one of this person.
export function MirrorBadge(): JSX.Element | null {
  const leaderName = useRoom((room) => findLeader(room)?.name);

  return leaderName === undefined ? null : (
    <Badge variant="secondary">{`Mirror of ${leaderName}`}</Badge>
  );
}
