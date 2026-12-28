import type { JSX } from 'react';

import {
  Sidebar,
  SidebarContent,
  SidebarHeader,
  SidebarMenuButton,
} from '@soba/ui/components/ui/sidebar';
import { Tabs } from '@soba/ui/components/ui/tabs';
import { cn } from '@soba/ui/lib/utils';
import { useEffect, useMemo, useRef, useState } from 'react';

import type { Screen, Stories } from './screens.ts';
import type { SidebarList } from './sidebar-list-panel.tsx';

import { FilterNote } from './filter-note.tsx';
import { FlowList } from './flow-list.tsx';
import { showDialog } from './open-dialog.ts';
import { toFlowHref, toScreenHref, toStateHref, toTitle } from './place.ts';
import { ProblemNote } from './problem-note.tsx';
import { ProjectSwitch } from './project-switch.tsx';
import { readSearchShortcut } from './read-search-shortcut.ts';
import { ScreenList } from './screen-list.tsx';
import { scrollToRow } from './scroll-to-row.ts';
import { SidebarFoot } from './sidebar-foot.tsx';
import { SidebarIcon } from './sidebar-icon.tsx';
import { SidebarListPanel } from './sidebar-list-panel.tsx';
import { SidebarLists } from './sidebar-lists.tsx';
import { sidebarRowVariants } from './sidebar-row-variants.ts';
import { UpdateCard } from './update-card.tsx';
import { useStateChangeFilter } from './use-state-change-filter.ts';

interface BoardSidebarProps {
  readonly openFlow: string | null;
  readonly openScreen: Screen;
  // The state that a press on a row or a card picked. Null for the page itself.
  readonly pickedState: string | null;
  readonly stories: Stories;
}

export function BoardSidebar(props: BoardSidebarProps): JSX.Element {
  const { openFlow, openScreen, pickedState, stories } = props;
  const { isChangedOnly, setIsChangedOnly, shownScreens } = useStateChangeFilter(stories.screens);
  const openTitle = toTitle(openScreen.path);

  const screenHref =
    pickedState === null ? toScreenHref(openTitle) : toStateHref(openTitle, pickedState);

  const openHref = openFlow === null ? screenHref : toFlowHref(openFlow);
  const navigation = useRef<HTMLElement>(null);

  // The open flow or screen brings its list. A person who only looks at the other list keeps it.
  const openCanvas = openFlow === null ? toScreenHref(openTitle) : openHref;
  const canvasList: SidebarList = openFlow === null ? 'screens' : 'flows';
  const [shownCanvas, setShownCanvas] = useState(openCanvas);
  const [openList, setOpenList] = useState(canvasList);

  if (shownCanvas !== openCanvas) {
    setShownCanvas(openCanvas);
    setOpenList(canvasList);
  }

  useEffect(() => {
    const link = navigation.current?.querySelector(`a[href="${CSS.escape(openHref)}"]`);

    if (link) {
      scrollToRow(link);
    }
  }, [openHref]);

  const hasFlows = stories.flows.length > 0;

  const screenList = (
    <ScreenList
      isChangedOnly={isChangedOnly}
      isFlowOpen={openFlow !== null}
      openScreen={openScreen}
      pickedState={pickedState}
      screens={shownScreens}
    />
  );

  const landmark = useMemo(() => <nav aria-label="Screens" ref={navigation} />, []);

  return (
    <Sidebar className="p-0" mobileLabel="Screens" variant="inset">
      <Tabs
        className="min-h-0 flex-1 gap-0"
        render={landmark}
        value={openList}
        onValueChange={setOpenList}
      >
        <SidebarHeader
          className="px-2.5 pt-2 pb-2.5 desktop-app:pt-0"
          data-tauri-drag-region="deep"
        >
          {/* The row of the traffic lights and of the button that hides the sidebar. */}
          <div className="hidden h-titlebar-row shrink-0 desktop-app:block" />
          <ProjectSwitch place="sidebar" />

          {/* It looks like a field, and the dialog that it opens holds the field itself. */}
          <SidebarMenuButton
            className={cn(
              sidebarRowVariants(),
              'bg-raised text-muted-foreground shadow-raised hover:bg-raised hover:text-muted-foreground active:bg-raised-pressed',
            )}
            onClick={() => {
              showDialog('search');
            }}
          >
            <SidebarIcon symbol="magnifyingglass" />
            <span className="flex-1">Search</span>

            <kbd aria-hidden className="font-sans text-xs">
              {readSearchShortcut()}
            </kbd>
          </SidebarMenuButton>

          {isChangedOnly && (
            <FilterNote
              onEnd={() => {
                setIsChangedOnly(false);
              }}
            />
          )}
        </SidebarHeader>

        {hasFlows ? (
          <SidebarLists openList={openList} onOpenChange={setOpenList}>
            <SidebarListPanel value="screens">{screenList}</SidebarListPanel>

            <SidebarListPanel value="flows">
              <FlowList
                flows={stories.flows}
                isChangedOnly={isChangedOnly}
                openFlow={openFlow}
                onShowScreens={() => {
                  setOpenList('screens');
                }}
              />
            </SidebarListPanel>
          </SidebarLists>
        ) : (
          <SidebarContent className="px-2.5 pb-3">{screenList}</SidebarContent>
        )}

        <ProblemNote haveFlowsFailed={stories.haveFlowsFailed} storiesProblem={stories.problem} />
        <UpdateCard />

        <SidebarFoot
          hasFlows={hasFlows}
          isChangedOnly={isChangedOnly}
          onChangedOnlyChange={setIsChangedOnly}
        />
      </Tabs>
    </Sidebar>
  );
}
