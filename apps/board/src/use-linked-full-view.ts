import type { Canvas } from './canvas.ts';
import type { Screen } from './screens.ts';
import type { FullView, FullViewOptions } from './use-full-view.ts';

import { useLinkNote } from './link-note.ts';
import { useFullView } from './use-full-view.ts';
import { usePageLinks } from './use-page-links.ts';

interface LinkedFullViewOptions extends FullViewOptions {
  readonly canvas: Canvas;
  readonly screens: readonly Screen[];
}

// The full view, with the links of its page. The note also says where a link leads that the board cannot follow.
export function useLinkedFullView(options: LinkedFullViewOptions): FullView {
  const { canvas, screens, slides } = options;
  const linkNote = useLinkNote();
  const fullView = useFullView(options);

  usePageLinks({ canvas, fullView, screens, slides });

  return { ...fullView, slideNote: fullView.slideNote ?? linkNote };
}
