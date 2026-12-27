import type { JSX } from 'react';

import { SidebarMenuButton, SidebarMenuItem } from '@soba/ui/components/ui/sidebar';
import { useMemo } from 'react';

import { toFlowHref, visitPlace } from './place.ts';
import { SidebarIcon } from './sidebar-icon.tsx';
import { sidebarRowVariants } from './sidebar-row-variants.ts';

interface FlowItemProps {
  readonly isOpen: boolean;
  readonly name: string;
}

export function FlowItem({ isOpen, name }: FlowItemProps): JSX.Element {
  const href = toFlowHref(name);

  // The link holds the row's content, because its own content wins over the button's.
  const link = useMemo(
    () => (
      <a
        href={href}
        onClick={() => {
          visitPlace(href);
        }}
      >
        <SidebarIcon symbol="arrow.triangle.branch" />
        <span className="flex-1 truncate">{name}</span>
      </a>
    ),
    [href, name],
  );

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-current={isOpen ? 'page' : undefined}
        className={sidebarRowVariants()}
        isActive={isOpen}
        render={link}
      />
    </SidebarMenuItem>
  );
}
