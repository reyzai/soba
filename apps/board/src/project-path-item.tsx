import type { JSX } from 'react';

import { BreadcrumbItem, BreadcrumbSeparator } from '@soba/ui/components/ui/breadcrumb';
import { useSidebar } from '@soba/ui/components/ui/sidebar';

import { useOpenProject } from './open-project.ts';
import { ProjectSwitch } from './project-switch.tsx';

// The project and its server in front of the board, while the sidebar with them is away.
export function ProjectPathItem(): JSX.Element | null {
  const hasProject = useOpenProject() !== null;
  const { isMobile, state } = useSidebar();
  const isSidebarAway = isMobile || state === 'collapsed';

  if (!hasProject || !isSidebarAway) {
    return null;
  }

  return (
    <>
      <BreadcrumbItem className="min-w-0 @max-4xl/header:shrink-0">
        <ProjectSwitch place="path" />
      </BreadcrumbItem>

      <BreadcrumbSeparator className="@max-4xl/header:hidden">/</BreadcrumbSeparator>
    </>
  );
}
