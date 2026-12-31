import type { JSX } from 'react';

import { SidebarMenu } from '@soba/ui/components/ui/sidebar';
import { useState } from 'react';

import type { Screen } from './screens.ts';

import { listTitlesOnPath, toFolderTree } from './folder-tree.ts';
import { toTitle } from './place.ts';
import { TreeItem } from './tree-item.tsx';

interface ScreenListProps {
  readonly isChangedOnly: boolean;
  // The canvas shows the page of `openScreen`, and no states of several pages.
  readonly isPageOpen: boolean;
  readonly openScreen: Screen;
  readonly pickedState: string | null;
  // All screens, or those with a new or a removed state.
  readonly screens: readonly Screen[];
}

export function ScreenList(props: ScreenListProps): JSX.Element {
  const { isChangedOnly, isPageOpen, openScreen, pickedState, screens } = props;
  const tree = toFolderTree(screens);
  const openTitle = toTitle(openScreen.path);
  const [shownTitle, setShownTitle] = useState(openTitle);
  const [wasChangedOnly, setWasChangedOnly] = useState(isChangedOnly);

  const [expandedTitles, setExpandedTitles] = useState<ReadonlySet<string>>(() => {
    const sections = tree.map(({ title }) => title);

    return new Set([...sections, ...listTitlesOnPath(openScreen.path)]);
  });

  if (shownTitle !== openTitle) {
    setShownTitle(openTitle);
    setExpandedTitles(new Set([...expandedTitles, ...listTitlesOnPath(openScreen.path)]));
  }

  // The new and the removed states are few, so the tree shows them all.
  if (wasChangedOnly !== isChangedOnly) {
    setWasChangedOnly(isChangedOnly);

    if (isChangedOnly) {
      const titles = screens.flatMap(({ path }) => listTitlesOnPath(path));

      setExpandedTitles(expandedTitles.union(new Set(titles)));
    }
  }

  function changeExpanded(title: string, isExpanded: boolean): void {
    setExpandedTitles((titles) =>
      isExpanded ? titles.union(new Set([title])) : titles.difference(new Set([title])),
    );
  }

  return (
    <SidebarMenu>
      {tree.map((node) => (
        <TreeItem
          areAllStatesShown={isChangedOnly}
          expandedTitles={expandedTitles}
          isSection
          key={node.title}
          node={node}
          onExpandedChange={changeExpanded}
          openTitle={isPageOpen ? openTitle : null}
          pickedState={pickedState}
        />
      ))}
    </SidebarMenu>
  );
}
