import { PROJECT_ID, SOBA_COMMAND } from '@soba/config';

import type { ListedProject, ProjectAvailability } from '#server/project.ts';

const LONGEST_ID = 40;

// The letters that Unicode does not take apart into a plain letter and a sign.
const PLAIN_LETTERS = new Map([
  ['ß', 'ss'],
  ['æ', 'ae'],
  ['đ', 'd'],
  ['ı', 'i'],
  ['ł', 'l'],
  ['ø', 'o'],
  ['œ', 'oe'],
]);

const GUIDE = 'https://raw.githubusercontent.com/reyzai/soba/main/skills/soba/references/set-up.md';

export const SHARE_COMMAND = `${SOBA_COMMAND} share`;

export interface NewProject {
  readonly id: string;
  readonly name: string;
  readonly serverAddress: string;
}

// Empty for a name without a Latin letter. The person then writes the ID.
export function toProjectId(name: string): string {
  return name
    .toLowerCase()
    .replaceAll(/[ßæđıłøœ]/gu, (letter) => PLAIN_LETTERS.get(letter) ?? '')
    .normalize('NFD')
    .replaceAll(/\p{M}/gu, '')
    .replaceAll(/[^\da-z]+/gu, '-')
    .replace(/^[^a-z]+/u, '')
    .slice(0, LONGEST_ID)
    .replace(/-+$/u, '');
}

// Why no new project can have the ID, or null.
export function findIdFault(
  id: string,
  projects: readonly ListedProject[],
  refusal: ProjectAvailability['refusal'],
): string | null {
  const owner = projects.find((project) => project.id === id);

  if (owner !== undefined) {
    return `“${owner.name}” has this ID already. Choose another one.`;
  }

  if (refusal === 'PROJECT_EXISTS') {
    return 'This ID is taken. Choose another one. If it is yours, run the share command again.';
  }

  return PROJECT_ID.safeParse(id).success
    ? null
    : 'Start with a letter. Use only a to z, digits and hyphens. “branch” and “live” are taken.';
}

function toSharedSettings({ id, name, serverAddress }: NewProject): readonly string[] {
  return [
    `  "name": ${JSON.stringify(name)},`,
    `  "project": ${JSON.stringify(id)},`,
    `  "server": { "address": ${JSON.stringify(serverAddress)} }`,
  ];
}

export function toSettingsFile(project: NewProject): string {
  return [
    '{',
    `${toSharedSettings(project).join('\n')},`,
    '  "storybooks": [{ "prefix": "web", "app": "." }]',
    '}',
  ].join('\n');
}

export function toAgentPrompt(project: NewProject): string {
  return `Set up Soba in this repository, and share its first board on the server of my team.

1. Follow ${GUIDE}, without the board on this computer. Step 3 takes its place. Install no package of Soba.
2. Put exactly these fields into soba.config.json, beside the ones that the guide needs. Make the file when it is missing:
{
${toSharedSettings(project).join('\n')}
}
3. Run \`${SHARE_COMMAND}\` in the background, and leave it open. When it needs cloudflared or my sign-in, tell me what to do.

Stop and ask me when there is no Storybook 10, or when soba.config.json names another project or server.
You are done when the command prints "Published" with a link. Give me that link.`;
}
