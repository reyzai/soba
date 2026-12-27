import type { JSX } from 'react';

import { Handle, Position } from '@xyflow/react';
import { useEffect } from 'react';

import { dropCard, useIsOnHoveredStep } from './highlight.ts';

interface StepHandlesProps {
  readonly card: string;
}

// The part of a card that belongs to the steps of its flow. React Flow draws no step without the handles.
// The ring shows the two cards of the step under the pointer, and it keeps its width on the screen.
export function StepHandles({ card }: StepHandlesProps): JSX.Element {
  const isOnHoveredStep = useIsOnHoveredStep(card);

  useEffect(
    () => (): void => {
      dropCard(card);
    },
    [card],
  );

  return (
    <>
      <Handle className="invisible" isConnectable={false} position={Position.Left} type="target" />
      <Handle className="invisible" isConnectable={false} position={Position.Right} type="source" />

      {isOnHoveredStep && (
        <div
          className="pointer-events-none absolute inset-0 rounded-3xl outline-step outline-solid"
          style={{ outlineWidth: 'calc(1.5px / var(--label-zoom))' }}
        />
      )}
    </>
  );
}
