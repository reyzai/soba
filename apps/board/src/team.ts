import { ExternalStore, useExternalStore } from './external-store.ts';

// Somebody who opened a board of this project before.
export interface TeamMember {
  // Only for two people with one name. Nothing else tells them apart.
  readonly email?: string;
  readonly id: string;
  readonly name: string;
  readonly photo?: string;
}

export interface Team {
  // The agents of this person on this Mac. Null in a browser, which can start none.
  readonly agents: readonly string[] | null;
  // The one who was here last stands first.
  readonly members: readonly TeamMember[];
  // The threads that mention this person since they looked at them.
  readonly unreadThreadIds: ReadonlySet<number>;
}

// The server fills it.
export const team = new ExternalStore<Team>({
  agents: null,
  members: [],
  unreadThreadIds: new Set(),
});

export function useTeam<Value>(select: (state: Team) => Value): Value {
  return useExternalStore(team, select);
}

export function readThreadMentions(threadId: number): void {
  const { unreadThreadIds } = team.state;

  if (unreadThreadIds.has(threadId)) {
    team.update({
      ...team.state,
      unreadThreadIds: new Set([...unreadThreadIds].filter((id) => id !== threadId)),
    });
  }
}
