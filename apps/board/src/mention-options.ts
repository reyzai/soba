import type { RunAgent } from '@soba/desktop/shell';

import type { AgentName } from '#server/mention.ts';
import type { ProjectPerson } from '#server/people-list.ts';

import { AGENTS, findAgentName } from './agent-names.ts';

// Without a name, the list shows only the first people, so the agents stay in view.
const MAX_FIRST_PEOPLE = 4;

const MAX_FOUND_PEOPLE = 20;

type Choice =
  | { readonly isTooOld: boolean; readonly kind: 'agent'; readonly name: AgentName }
  | { readonly kind: 'person'; readonly person: ProjectPerson }
  | { readonly kind: 'setup' };

export interface MentionOption {
  readonly choice: Choice;
  readonly key: string;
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

// Where no agent is in the list, a person who types one needs the reason.
export function isAgentName(query: string): boolean {
  return query.trim() !== '' && AGENTS.some(({ name }) => hasWord(name, query));
}

interface MentionSources {
  // Null where a mention starts no agent.
  readonly agents: readonly RunAgent[] | null;
  readonly people: readonly ProjectPerson[];
}

interface MentionSearch {
  readonly myId: string | undefined;
  // The people of the open thread. They stand first.
  readonly participantIds: readonly string[];
  readonly query: string;
}

function findAgentOptions(
  agents: readonly RunAgent[] | null,
  query: string,
): readonly MentionOption[] {
  if (agents?.length === 0 && query === '') {
    return [{ choice: { kind: 'setup' }, key: 'setup' }];
  }

  return (agents ?? [])
    .flatMap(({ agent, isTooOld }) => {
      const name = findAgentName(agent);

      return name !== undefined && hasWord(name, query) ? [{ isTooOld, name }] : [];
    })
    .toSorted((one, other) => rankName(one.name, query) - rankName(other.name, query))
    .map(({ isTooOld, name }) => ({
      choice: { isTooOld, kind: 'agent', name },
      key: `agent-${name}`,
    }));
}

export function findMentionOptions(
  { agents, people }: MentionSources,
  { myId, participantIds, query }: MentionSearch,
): MentionOptions {
  const found = people
    .filter(({ id, name }) => id !== myId && hasWord(name, query))
    .toSorted(
      (one, other) =>
        rankName(one.name, query) - rankName(other.name, query) ||
        Number(participantIds.includes(other.id)) - Number(participantIds.includes(one.id)),
    );

  const shown = found.slice(0, query === '' ? MAX_FIRST_PEOPLE : MAX_FOUND_PEOPLE);

  return {
    hiddenPeopleCount: found.length - shown.length,
    options: [
      ...shown.map((person): MentionOption => ({
        choice: { kind: 'person', person },
        key: person.id,
      })),
      ...findAgentOptions(agents, query),
    ],
  };
}
