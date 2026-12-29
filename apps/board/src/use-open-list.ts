import { useState } from 'react';

import type { SidebarList } from './sidebar-list-panel.tsx';

interface OpenCanvas {
  readonly address: string;
  readonly list: SidebarList;
}

// The open flow or screen brings its list. A person who only looks at another list keeps it, and one in the Inbox
// goes there from comment to comment.
export function useOpenList({
  address,
  list,
}: OpenCanvas): readonly [SidebarList, (list: SidebarList) => void] {
  const [shownCanvas, setShownCanvas] = useState(address);
  const [openList, setOpenList] = useState(list);

  if (shownCanvas !== address) {
    setShownCanvas(address);

    if (openList !== 'inbox') {
      setOpenList(list);
    }
  }

  return [openList, setOpenList];
}
