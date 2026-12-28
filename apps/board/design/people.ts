import type { Author } from '#server/thread.ts';
import type { TeamMember } from '#src/team.ts';

// An invented team. The person of this board is Ada.
export const ADA = { id: 'person-ada', name: 'Ada Holm' } as const;
export const MIRA = { id: 'person-mira', name: 'Mira Lind' } as const;
const NOAH = { id: 'person-noah', name: 'Noah Berg' } as const;
const GOKCE = { id: 'person-gokce', name: 'Gökçe Yıldız' } as const;
const TOMAS = { id: 'person-tomas', name: 'Tomás Rey' } as const;

export const MEMBERS: readonly TeamMember[] = [ADA, NOAH, MIRA, GOKCE, TOMAS];

export const NAMESAKES: readonly TeamMember[] = [
  ADA,
  MIRA,
  { email: 'noah.berg@lumen.example', id: 'person-noah', name: 'Noah Berg' },
  { email: 'n.berg@lumen.example', id: 'person-noah-2', name: 'Noah Berg' },
  TOMAS,
];

export const LONG_NAMES: readonly TeamMember[] = [
  ADA,
  {
    id: 'person-maria',
    name: 'María Fernanda de la Concepción Villanueva-Etxeberria y Montenegro',
  },
  { id: 'person-wolfe', name: 'Wolfeschlegelsteinhausenbergerdorff-Lindqvist' },
  MIRA,
];

const FIRST_NAMES = [
  'Aino',
  'Bram',
  'Cleo',
  'Dario',
  'Elif',
  'Femke',
  'Goran',
  'Hana',
  'Ivo',
  'Mina',
];

const LAST_NAMES = ['Aalto', 'Brandt', 'Costa', 'Moreau'];

export const MANY_PEOPLE: readonly TeamMember[] = [
  ...MEMBERS,
  ...LAST_NAMES.flatMap((last) =>
    FIRST_NAMES.map((first) => ({ id: `person-${first}-${last}`, name: `${first} ${last}` })),
  ),
];

function toAuthor(person: TeamMember, agentName?: string): Author {
  return {
    ...(agentName !== undefined && { agentName }),
    id: person.id,
    isAgent: agentName !== undefined,
    kind: 'person',
    name: person.name,
  };
}

export function writeAgent(agentName: string): Author {
  return toAuthor(ADA, agentName);
}

export const BY_ADA = toAuthor(ADA);
export const BY_MIRA = toAuthor(MIRA);
export const BY_MIRA_CODEX = toAuthor(MIRA, 'Codex');
export const BY_NOAH = toAuthor(NOAH);
export const BY_JONAS = toAuthor({ id: 'person-jonas', name: 'Jonas Falk' });
export const FORMER = { id: 'person-jonas', name: 'Jonas Falk' } as const;
