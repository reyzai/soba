import type { JSX } from 'react';

import { useSyncExternalStore } from 'react';

import type { MirroredPage } from './mirror-frame.ts';

import { CursorMark } from './cursor-mark.tsx';
import { toFullViewPoint } from './cursor-points.ts';
import { findOpenPage } from './open-page.ts';
import { useRoom } from './room.ts';
import { useSettings } from './settings.ts';
import { usePageRects } from './use-page-rects.ts';

interface PageCursorsProps {
  readonly maxPageWidth: number | undefined;
  readonly page: MirroredPage;
}

function subscribeToResize(onChange: () => void): () => void {
  globalThis.addEventListener('resize', onChange);

  return () => {
    globalThis.removeEventListener('resize', onChange);
  };
}

// In the Mac app the page starts below the title bar.
function readPageHeight(): number {
  return findOpenPage()?.querySelector('iframe')?.clientHeight ?? innerHeight;
}

// The cursors of the others on the page that fills the window.
export function PageCursors({ maxPageWidth, page }: PageCursorsProps): JSX.Element {
  const cursors = useRoom((room) => room.cursors);
  const participants = useRoom((room) => room.participants);
  const areCursorsShown = useSettings((settings) => settings.areCursorsShown);
  const listedPeople = areCursorsShown ? participants : [];
  const height = useSyncExternalStore(subscribeToResize, readPageHeight);
  const windowWidth = useSyncExternalStore(subscribeToResize, () => innerWidth);
  const pageRect = usePageRects()(page.card);
  const width = Math.min(windowWidth, maxPageWidth ?? windowWidth);

  return (
    <div
      className="pointer-events-none absolute inset-y-0 overflow-clip"
      style={{ '--zoom': 1, width }}
    >
      {listedPeople.map(({ color, id, name }) => {
        const cursor = cursors.get(id);

        // Beside the pages, the same point is somewhere else in another size.
        const isOnPage =
          cursor?.canvas === page.canvas &&
          (cursor.page === null
            ? cursor.viewport === page.viewport
            : cursor.page.card === page.card);

        const point =
          isOnPage && pageRect ? toFullViewPoint(cursor, pageRect, { height, width }) : undefined;

        return point && <CursorMark color={color} key={id} name={name} point={point} />;
      })}
    </div>
  );
}
