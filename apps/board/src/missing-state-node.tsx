import type { Node, NodeProps } from '@xyflow/react';
import type { JSX } from 'react';

import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from '@soba/ui/components/ui/empty';

import { StepHandles } from './step-handles.tsx';

export type MissingStateFlowNode = Node<{ readonly id: string }, 'missing-state'>;

// Stands in a flow at the place of a state that the stories do not have. Its text keeps its size on the
// screen, as the name of a card does.
export function MissingStateNode({ data }: NodeProps<MissingStateFlowNode>): JSX.Element {
  return (
    <article className="relative flex size-full items-center justify-center">
      <StepHandles card={data.id} />

      <div
        className="absolute inset-0 rounded-3xl border-dashed border-destructive/60"
        style={{ borderWidth: 'calc(2px / var(--label-zoom))' }}
      />

      <Empty
        className="flex-none p-2"
        style={{
          transform: 'scale(calc(1 / var(--label-zoom)))',
          width: 'calc(100% * var(--label-zoom))',
        }}
      >
        <EmptyHeader>
          <EmptyTitle>This state does not exist</EmptyTitle>

          <EmptyDescription className="wrap-anywhere">
            {`The flow names ${data.id}, and no story has this ID.`}
          </EmptyDescription>
        </EmptyHeader>
      </Empty>
    </article>
  );
}
