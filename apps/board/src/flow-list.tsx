import type { JSX } from 'react';

import { Button } from '@soba/ui/components/ui/button';
import {
  Empty,
  EmptyContent,
  EmptyDescription,
  EmptyHeader,
  EmptyTitle,
} from '@soba/ui/components/ui/empty';
import { SidebarMenu } from '@soba/ui/components/ui/sidebar';

import type { Flow } from './flow.ts';

import { useBoard } from './board-context.ts';
import { capsuleVariants } from './capsule-variants.ts';
import { FlowItem } from './flow-item.tsx';
import { listFlowStates } from './flow.ts';

interface FlowListProps {
  readonly flows: readonly Flow[];
  readonly isChangedOnly: boolean;
  readonly onShowScreens: () => void;
  readonly openFlow: string | null;
}

// The flows of the board, or those with a new or a removed state.
export function FlowList(props: FlowListProps): JSX.Element {
  const { flows, isChangedOnly, onShowScreens, openFlow } = props;
  const { changes } = useBoard();

  const changedFlows = new Set(
    flows.filter((flow) =>
      [...listFlowStates(flow)].some((id) => changes?.states.has(id) === true),
    ),
  );

  // The open flow keeps its row, also when none of its states is new or removed.
  const shownFlows = flows.filter(
    (flow) => !isChangedOnly || flow.name === openFlow || changedFlows.has(flow),
  );

  return (
    <>
      <SidebarMenu>
        {shownFlows.map(({ name }) => (
          <FlowItem isOpen={name === openFlow} key={name} name={name} />
        ))}
      </SidebarMenu>

      {isChangedOnly && changedFlows.size === 0 && (
        <Empty>
          <EmptyHeader>
            <EmptyTitle>No flow has a new or removed state</EmptyTitle>
            <EmptyDescription>The screens have them.</EmptyDescription>
          </EmptyHeader>

          <EmptyContent>
            <Button
              className={capsuleVariants()}
              size="sm"
              variant="outline"
              onClick={onShowScreens}
            >
              Show the screens
            </Button>
          </EmptyContent>
        </Empty>
      )}
    </>
  );
}
