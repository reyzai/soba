import type { JSX } from 'react';

import { BreadcrumbItem, BreadcrumbSeparator } from '@soba/ui/components/ui/breadcrumb';
import { useSidebar } from '@soba/ui/components/ui/sidebar';

import { ProjectSwitch } from './project-switch.tsx';
import { useProjects } from './projects-context.ts';

// The project in front of the board, while the sidebar with its menu is away.
export function ProjectPathItem(): JSX.Element | null {
  const hasProjects = useProjects() !== null;
  const { isMobile, state } = useSidebar();
  const isSidebarAway = isMobile || state === 'collapsed';

  if (!hasProjects || !isSidebarAway) {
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
