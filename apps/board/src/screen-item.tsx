import type { JSX } from 'react';

import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@soba/ui/components/ui/sidebar';
import { useMemo } from 'react';

import type { ScreenNode } from './folder-tree.ts';

import { useBoard } from './board-context.ts';
import { findPageIcon, OTHER_PAGE_ICON } from './find-page-icon.ts';
import { toScreenHref, visitPlace } from './place.ts';
import { RowCounts } from './row-counts.tsx';
import { SidebarIcon } from './sidebar-icon.tsx';
import { sidebarRowVariants } from './sidebar-row-variants.ts';
import { toListedStateHref } from './state-changes.ts';
import { StateItem } from './state-item.tsx';

interface ScreenItemProps {
  readonly areStatesShown: boolean;
  readonly isOpen: boolean;
  readonly node: ScreenNode;
  readonly pickedState: string | null;
}

export function ScreenItem(props: ScreenItemProps): JSX.Element {
  const { areStatesShown, isOpen, node, pickedState } = props;
  const { name, screen, title } = node;
  const { changes } = useBoard();

  // A screen that is gone has no canvas of its own.
  const removedState = screen.states.every(({ id }) => changes?.states.get(id) === 'removed')
    ? screen.states[0]
    : undefined;

  const href =
    removedState === undefined
      ? toScreenHref(title)
      : toListedStateHref(changes, title, removedState);

  const symbol = findPageIcon(title);

  // The link holds the row's content, because its own content wins over the button's.
  const link = useMemo(
    () => (
      <a
        href={href}
        onClick={() => {
          visitPlace(href);
        }}
      >
        <SidebarIcon fallback={OTHER_PAGE_ICON} symbol={symbol} />
        <span className="flex-1 truncate">{name}</span>
        <RowCounts node={node} />
      </a>
    ),
    [href, name, node, symbol],
  );

  return (
    <SidebarMenuItem>
      <SidebarMenuButton
        aria-current={isOpen ? 'page' : undefined}
        className={sidebarRowVariants()}
        isActive={isOpen && pickedState === null}
        render={link}
      />

      {areStatesShown && (
        <SidebarMenu className="tree-level w-auto">
          {screen.states.map((state) => (
            <StateItem
              isPicked={isOpen && pickedState === state.name}
              key={state.id}
              state={state}
              title={title}
            />
          ))}
        </SidebarMenu>
      )}
    </SidebarMenuItem>
  );
}
