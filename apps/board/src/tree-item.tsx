import type { JSX } from 'react';

import type { TreeNode } from './folder-tree.ts';

import { FolderItem } from './folder-item.tsx';
import { ScreenItem } from './screen-item.tsx';

interface TreeItemProps {
  // Each screen shows its states, and not only the open one.
  readonly areAllStatesShown: boolean;
  readonly expandedTitles: ReadonlySet<string>;
  readonly isSection: boolean;
  readonly node: TreeNode;
  readonly onExpandedChange: (title: string, isExpanded: boolean) => void;
  // Null while a flow is open.
  readonly openTitle: string | null;
  readonly pickedState: string | null;
}

export function TreeItem(props: TreeItemProps): JSX.Element {
  const { areAllStatesShown, expandedTitles, isSection, node, onExpandedChange } = props;
  const { openTitle, pickedState } = props;

  if ('screen' in node) {
    const isOpen = node.title === openTitle;

    return (
      <ScreenItem
        areStatesShown={isOpen || areAllStatesShown}
        isOpen={isOpen}
        node={node}
        pickedState={pickedState}
      />
    );
  }

  return (
    <FolderItem
      isExpanded={expandedTitles.has(node.title)}
      isSection={isSection}
      node={node}
      onExpandedChange={(isExpanded) => {
        onExpandedChange(node.title, isExpanded);
      }}
    >
      {node.children.map((child) => (
        <TreeItem
          areAllStatesShown={areAllStatesShown}
          expandedTitles={expandedTitles}
          isSection={false}
          key={child.title}
          node={child}
          onExpandedChange={onExpandedChange}
          openTitle={openTitle}
          pickedState={pickedState}
        />
      ))}
    </FolderItem>
  );
}
