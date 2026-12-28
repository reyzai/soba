import type { JSX } from 'react';

import type { OpenProject } from './open-project.ts';
import type { SwitchPlace } from './project-switch-variants.ts';

import { toSwitchLabel, toSwitchTooltip } from './describe-open-project.ts';
import { OpenProjectLabel } from './open-project-label.tsx';
import { projectSwitchVariants } from './project-switch-variants.ts';
import { showServerMenu } from './server-menu.ts';

interface ServerMenuButtonProps {
  readonly open: OpenProject;
  readonly place: SwitchPlace;
}

// With one project, there is nothing to choose in the page.
export function ServerMenuButton({ open, place }: ServerMenuButtonProps): JSX.Element {
  return (
    <button
      aria-haspopup="menu"
      aria-label={toSwitchLabel(open)}
      className={projectSwitchVariants({ isButton: true, place })}
      onClick={({ currentTarget }) => {
        showServerMenu(currentTarget, 'below');
      }}
      title={toSwitchTooltip(open)}
      type="button"
    >
      <OpenProjectLabel hasMenu open={open} place={place} />
    </button>
  );
}
