import type { OpenProject } from './open-project.ts';

import { readComputerName } from './read-computer-name.ts';

// What a screen reader says of the button.
export function toSwitchLabel({ project, serverName }: OpenProject): string {
  const name = project.hasNamesake ? `${project.name} ${project.id ?? ''}` : project.name;

  return serverName === null
    ? `${name}, ${readComputerName()}, No sign-in`
    : `${name}, ${serverName}`;
}

// The long names are cut in the button, and whole here.
export function toSwitchTooltip({ project, serverName }: OpenProject): string {
  const name = project.id === null ? project.name : `${project.name} (${project.id})`;

  return `${name} on ${serverName ?? readComputerName()}`;
}
