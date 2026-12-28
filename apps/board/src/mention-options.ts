import { MenuOption } from '@lexical/react/LexicalMenuOption';

import type { Team, TeamMember } from './team.ts';

// Without a name, the list shows only the first people, so the agents stay in view.
const MAX_FIRST_PEOPLE = 4;

const MAX_FOUND_PEOPLE = 20;

type Choice =
  | { readonly kind: 'agent'; readonly name: string }
  | { readonly kind: 'person'; readonly member: TeamMember }
  | { readonly kind: 'setup' };

function toChoiceName(choice: Choice): string {
  if (choice.kind === 'setup') {
    return '';
  }

  return choice.kind === 'agent' ? choice.name : choice.member.name;
}

export class MentionOption extends MenuOption {
  public readonly choice: Choice;

  public constructor(choice: Choice) {
    super(choice.kind === 'person' ? choice.member.id : `${choice.kind}-${toChoiceName(choice)}`);

    this.choice = choice;
  }
}

export interface MentionOptions {
  readonly hiddenPeopleCount: number;
  // The people, then the agents.
  readonly options: readonly MentionOption[];
}

// A person types "gokce" for "Gökçe", and "isil" for "Işıl".
function toPlainLetters(text: string): string {
  return text.normalize('NFD').replaceAll(/\p{M}/gu, '').toLowerCase().replaceAll('ı', 'i');
}

function hasWord(name: string, query: string): boolean {
  return ` ${toPlainLetters(name)}`.includes(` ${toPlainLetters(query)}`);
}

// "@cod" finds Codex before Claude Code.
function rankName(name: string, query: string): number {
  return toPlainLetters(name).startsWith(toPlainLetters(query)) ? 0 : 1;
}

const AGENT_NAMES = ['Udon', 'Claude Code', 'Codex'];

// A browser has no agents in the list. A person who types one there needs the reason.
export function isAgentName(query: string): boolean {
  return AGENT_NAMES.some((name) => hasWord(name, query));
}

interface MentionSearch {
  readonly myId: string | undefined;
  // An edit starts no agent, so it names none.
  readonly isEdit: boolean;
  // The people of the open thread. They stand first.
  readonly participantIds: readonly string[];
  readonly query: string;
}

export function findMentionOptions(
  { agents, members }: Pick<Team, 'agents' | 'members'>,
  { isEdit, myId, participantIds, query }: MentionSearch,
): MentionOptions {
  const myAgents = isEdit ? null : agents;

  const people = members
    .filter(({ id, name }) => id !== myId && hasWord(name, query))
    .toSorted(
      (one, other) =>
        rankName(one.name, query) - rankName(other.name, query) ||
        Number(participantIds.includes(other.id)) - Number(participantIds.includes(one.id)),
    );

  const shownPeople = people.slice(0, query === '' ? MAX_FIRST_PEOPLE : MAX_FOUND_PEOPLE);

  const shownAgents =
    myAgents
      ?.filter((name) => hasWord(name, query))
      .toSorted((one, other) => rankName(one, query) - rankName(other, query)) ?? [];

  return {
    hiddenPeopleCount: people.length - shownPeople.length,
    options: [
      ...shownPeople.map((member) => new MentionOption({ kind: 'person', member })),
      ...shownAgents.map((name) => new MentionOption({ kind: 'agent', name })),
      ...(myAgents?.length === 0 && query === '' ? [new MentionOption({ kind: 'setup' })] : []),
    ],
  };
}
