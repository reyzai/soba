import type { JSX } from 'react';

import { SidebarMenuButton, SidebarMenuItem } from '@soba/ui/components/ui/sidebar';
import { useMemo } from 'react';

import type { ScreenState } from './screens.ts';

import { useBoard } from './board-context.ts';
import { OpenThreadCount } from './open-thread-count.tsx';
import { toStateHref, visitPlace } from './place.ts';
import { sidebarRowVariants } from './sidebar-row-variants.ts';
import { StateChangeBadge } from './state-change-badge.tsx';
import { findStateMark, toListedStateHref } from './state-changes.ts';

interface StateItemProps {
  readonly isPicked: boolean;
  readonly state: ScreenState;
  // The title of the state's screen.
  readonly title: string;
}

export function StateItem({ isPicked, state, title }: StateItemProps): JSX.Element {
  const { id, name } = state;
  const { changes } = useBoard();
  const href = toListedStateHref(changes, title, state);
  const change = findStateMark(changes, id);

  const link = useMemo(
    () => (
      <a
        href={href}
        onClick={() => {
          visitPlace(href);
        }}
      >
        <span className="flex-1 truncate">{name}</span>
        {change !== undefined && <StateChangeBadge change={change} />}
        <OpenThreadCount stateHrefs={[toStateHref(title, name)]} />
      </a>
    ),
    [change, href, name, title],
  );

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-current={isPicked ? 'location' : undefined}
        className={sidebarRowVariants({ variant: 'state' })}
        isActive={isPicked}
        render={link}
      />
    </SidebarMenuItem>
  );
}
