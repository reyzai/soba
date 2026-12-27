import type { JSX } from 'react';

import type { TreeNode } from './folder-tree.ts';

import { listStateHrefs } from './folder-tree.ts';
import { OpenThreadCount } from './open-thread-count.tsx';

interface RowCountsProps {
  readonly node: TreeNode;
}

// How many open threads and states a page or a folder of the sidebar holds.
export function RowCounts({ node }: RowCountsProps): JSX.Element {
  const stateHrefs = listStateHrefs(node);

  return (
    <>
      <OpenThreadCount stateHrefs={stateHrefs} />

      <span className="shrink-0 text-xs font-normal text-muted-foreground tabular-nums">
        {stateHrefs.length}
        <span className="sr-only">{stateHrefs.length === 1 ? ' state' : ' states'}</span>
      </span>
    </>
  );
}
