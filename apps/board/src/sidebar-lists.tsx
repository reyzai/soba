import type { JSX, ReactNode } from 'react';

import { useEffect, useEffectEvent, useLayoutEffect, useRef } from 'react';

import type { SidebarList } from './sidebar-list-panel.tsx';

// A list counts as the open one from here on, so a slow swipe changes the tab before it ends.
const OPEN_SHARE = 0.6;

interface SidebarListsProps {
  // A `SidebarListPanel` for each list.
  readonly children: ReactNode;
  readonly onOpenChange: (list: SidebarList) => void;
  readonly openList: SidebarList;
}

// The lists side by side. The browser itself moves them with the finger and snaps them, so no code runs while
// they slide.
export function SidebarLists(props: SidebarListsProps): JSX.Element {
  const { children, onOpenChange, openList } = props;
  const track = useRef<HTMLDivElement>(null);
  // The list that the last slide leads to. A swipe has already moved the track when its tab opens.
  const shownList = useRef<SidebarList>(null);

  useLayoutEffect(() => {
    if (shownList.current !== openList) {
      const panel = track.current?.querySelector<HTMLElement>(`[data-list=${openList}]`);

      // A new sidebar starts at its open list. After that the class says how the track moves.
      track.current?.scrollTo({
        behavior: shownList.current === null ? 'instant' : 'auto',
        left: panel?.offsetLeft ?? 0,
      });

      shownList.current = openList;
    }
  }, [openList]);

  const takeSwipe = useEffectEvent((entries: readonly IntersectionObserverEntry[]) => {
    const seen = entries.find(({ intersectionRatio }) => intersectionRatio >= OPEN_SHARE)?.target;
    const list = seen instanceof HTMLElement ? seen.dataset['list'] : undefined;

    if ((list === 'flows' || list === 'inbox' || list === 'screens') && list !== openList) {
      shownList.current = list;
      onOpenChange(list);
    }
  });

  useEffect(() => {
    const observer = new IntersectionObserver(takeSwipe, {
      root: track.current,
      threshold: OPEN_SHARE,
    });

    for (const panel of track.current?.children ?? []) {
      observer.observe(panel);
    }

    return (): void => {
      observer.disconnect();
    };
  }, []);

  return (
    <div
      className="relative no-scrollbar flex min-h-0 flex-1 snap-x snap-mandatory overflow-x-auto overflow-y-hidden overscroll-x-contain motion-safe:scroll-smooth"
      ref={track}
    >
      {children}
    </div>
  );
}
