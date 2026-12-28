import type { JSX } from 'react';

import { ViewportPortal } from '@xyflow/react';

import { CursorMark } from './cursor-mark.tsx';
import { toCanvasPoint } from './cursor-points.ts';
import { useRoom } from './room.ts';
import { useSettings } from './settings.ts';
import { usePageRects } from './use-page-rects.ts';

interface CanvasCursorsProps {
  readonly canvas: string;
  // The name of the size.
  readonly viewport: string;
}

// The cursors of the others on this canvas. Only this part renders when one of them moves.
export function CanvasCursors({ canvas, viewport }: CanvasCursorsProps): JSX.Element {
  const areCursorsShown = useSettings((settings) => settings.areCursorsShown);
  const cursors = useRoom((room) => room.cursors);
  const participants = useRoom((room) => room.participants);
  const listedPeople = areCursorsShown ? participants : [];
  const findPageRect = usePageRects();

  return (
    <ViewportPortal>
      {listedPeople.map(({ color, id, name }) => {
        const cursor = cursors.get(id);

        // Beside the pages, the same point is somewhere else in another size.
        const isHere =
          cursor?.canvas === canvas && (cursor.page !== null || cursor.viewport === viewport);

        const point = isHere ? toCanvasPoint(cursor, findPageRect) : undefined;

        return point && <CursorMark color={color} key={id} name={name} point={point} />;
      })}
    </ViewportPortal>
  );
}
