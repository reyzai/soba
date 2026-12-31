import type { JSX } from 'react';

import { Sidebar, SidebarContent, SidebarHeader } from '@soba/ui/components/ui/sidebar';
import { Tabs } from '@soba/ui/components/ui/tabs';
import { useEffect, useMemo, useRef } from 'react';

import type { Screen, Stories } from './screens.ts';

import { useBoard } from './board-context.ts';
import { FilterNote } from './filter-note.tsx';
import { FlowList } from './flow-list.tsx';
import { InboxList } from './inbox-list.tsx';
import { toFlowHref, toScreenHref, toStateHref, toTitle } from './place.ts';
import { ProblemNote } from './problem-note.tsx';
import { ProjectSwitch } from './project-switch.tsx';
import { ScreenList } from './screen-list.tsx';
import { scrollToRow } from './scroll-to-row.ts';
import { SearchButton } from './search-button.tsx';
import { SidebarFoot } from './sidebar-foot.tsx';
import { SidebarListPanel } from './sidebar-list-panel.tsx';
import { SidebarLists } from './sidebar-lists.tsx';
import { UpdateCard } from './update-card.tsx';
import { useInbox } from './use-inbox.ts';
import { useOpenList } from './use-open-list.ts';
import { useStateChangeFilter } from './use-state-change-filter.ts';

interface BoardSidebarProps {
  // The canvas shows states of several pages, so no page of the list is the open one.
  readonly isSelectionOpen: boolean;
  readonly openFlow: string | null;
  readonly openScreen: Screen;
  // The state that a press on a row or a card picked. Null for the page itself.
  readonly pickedState: string | null;
  readonly stories: Stories;
}

export function BoardSidebar(props: BoardSidebarProps): JSX.Element {
  const { isSelectionOpen, openFlow, openScreen, pickedState, stories } = props;
  const { isChangedOnly, setIsChangedOnly, shownScreens } = useStateChangeFilter(stories.screens);
  const { name: openBoard } = useBoard();
  const inboxItems = useInbox();
  const openTitle = toTitle(openScreen.path);

  const screenHref =
    pickedState === null ? toScreenHref(openTitle) : toStateHref(openTitle, pickedState);

  const openHref = openFlow === null ? screenHref : toFlowHref(openFlow);
  const navigation = useRef<HTMLElement>(null);

  const [openList, setOpenList] = useOpenList({
    address: openFlow === null ? toScreenHref(openTitle) : openHref,
    list: openFlow === null ? 'screens' : 'flows',
  });

  useEffect(() => {
    const link = navigation.current?.querySelector(`a[href="${CSS.escape(openHref)}"]`);

    if (link) {
      scrollToRow(link);
    }
  }, [openHref]);

  const hasFlows = stories.flows.length > 0;
  const hasInbox = openBoard !== undefined;
  const isInboxOpen = openList === 'inbox';

  const screenList = (
    <ScreenList
      isChangedOnly={isChangedOnly}
      isPageOpen={openFlow === null && !isSelectionOpen}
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
          {/* The search finds pages and flows, and no comment. */}
          {!isInboxOpen && <SearchButton />}
        </SidebarHeader>

        {isChangedOnly && !isInboxOpen && (
          <div className="px-2.5 pb-2.5">
            <FilterNote
              onEnd={() => {
                setIsChangedOnly(false);
              }}
            />
          </div>
        )}

        {hasFlows || hasInbox ? (
          <SidebarLists openList={openList} onOpenChange={setOpenList}>
            <SidebarListPanel value="screens">{screenList}</SidebarListPanel>

            {hasFlows && (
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
            )}

            {hasInbox && (
              <SidebarListPanel value="inbox">
                <InboxList items={inboxItems} />
              </SidebarListPanel>
            )}
          </SidebarLists>
        ) : (
          <SidebarContent className="px-2.5 pb-3">{screenList}</SidebarContent>
        )}

        <ProblemNote haveFlowsFailed={stories.haveFlowsFailed} storiesProblem={stories.problem} />
        <UpdateCard />

        <SidebarFoot
          hasFlows={hasFlows}
          hasInbox={hasInbox}
          isInboxOpen={isInboxOpen}
          unreadCount={inboxItems.length}
          isChangedOnly={isChangedOnly}
          onChangedOnlyChange={setIsChangedOnly}
        />
      </Tabs>
    </Sidebar>
  );
}
