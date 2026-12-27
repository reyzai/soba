import type { JSX, ReactNode } from 'react';

import { BoardIcon } from '@soba/ui/components/ui/board-icon';
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from '@soba/ui/components/ui/collapsible';
import { SidebarMenu, SidebarMenuButton, SidebarMenuItem } from '@soba/ui/components/ui/sidebar';
import { cn } from '@soba/ui/lib/utils';

import type { FolderNode } from './folder-tree.ts';

import { RowCounts } from './row-counts.tsx';
import { SidebarIcon } from './sidebar-icon.tsx';
import { sidebarRowVariants } from './sidebar-row-variants.ts';

const MENU_ITEM = <SidebarMenuItem />;
const ROW = <SidebarMenuButton />;

interface FolderItemProps {
  readonly children: ReactNode;
  readonly isExpanded: boolean;
  // A folder of the first level is a section: a small name with no icon.
  readonly isSection: boolean;
  readonly node: FolderNode;
  readonly onExpandedChange: (isExpanded: boolean) => void;
}

export function FolderItem(props: FolderItemProps): JSX.Element {
  const { children, isExpanded, isSection, node, onExpandedChange } = props;

  return (
    <Collapsible
      className={cn({ 'not-first:pt-3': isSection })}
      onOpenChange={onExpandedChange}
      open={isExpanded}
      render={MENU_ITEM}
    >
      <CollapsibleTrigger
        className={cn(
          sidebarRowVariants({ variant: isSection ? 'section' : 'default' }),
          'group/folder',
        )}
        render={ROW}
      >
        {!isSection && <SidebarIcon symbol="folder" />}

        <span className="flex min-w-0 flex-1 items-center gap-0.5">
          <span className="truncate">{node.name}</span>

          <BoardIcon
            symbol="chevron.right"
            className="size-3.5 text-muted-foreground transition-transform duration-200 group-data-panel-open/folder:rotate-90 motion-reduce:duration-0"
          />
        </span>

        {!isExpanded && node.children.length > 0 && <RowCounts node={node} />}
      </CollapsibleTrigger>

      <CollapsibleContent>
        <SidebarMenu className={cn({ 'tree-level w-auto': !isSection })}>{children}</SidebarMenu>
      </CollapsibleContent>
    </Collapsible>
  );
}
