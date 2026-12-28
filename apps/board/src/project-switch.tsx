import type { JSX } from 'react';

import type { SwitchPlace } from './project-switch-variants.ts';

import { toSwitchTooltip } from './describe-open-project.ts';
import { OpenProjectLabel } from './open-project-label.tsx';
import { useOpenProject } from './open-project.ts';
import { ProjectMenuButton } from './project-menu-button.tsx';
import { projectSwitchVariants } from './project-switch-variants.ts';
import { useProjects } from './projects-context.ts';
import { ServerMenuButton } from './server-menu-button.tsx';
import { hasServerMenu } from './server-menu.ts';

interface ProjectSwitchProps {
  readonly place: SwitchPlace;
}

// The open project and its server, and the way to the others. Only the Mac app has other servers.
export function ProjectSwitch({ place }: ProjectSwitchProps): JSX.Element | null {
  const open = useOpenProject();
  const context = useProjects();

  if (open === null) {
    return null;
  }

  if (context !== null) {
    return <ProjectMenuButton context={context} open={open} place={place} />;
  }

  if (hasServerMenu()) {
    return <ServerMenuButton open={open} place={place} />;
  }

  return (
    <div
      className={projectSwitchVariants({ isButton: false, place })}
      title={toSwitchTooltip(open)}
    >
      <OpenProjectLabel hasMenu={false} open={open} place={place} />
    </div>
  );
}
