import type { NamedAnchor, PagePicture, Size } from '@soba/bridge';

import type { PageEdits } from './page-edits.ts';

// The board and its painter have one origin and one storage, so they share the channel. A page of a story has another
// origin and cannot reach it.
export const PAINTER_CHANNEL = 'soba-painter';

export interface PaintRequest {
  readonly anchors: readonly NamedAnchor[];
  // The new texts of the team.
  readonly edits: PageEdits;
  readonly id: string;
  // The picture is as high as the content of the page.
  readonly isFullHeight: boolean;
  readonly screen: Size;
  readonly theme: 'dark' | 'light';
  readonly url: string;
}

export interface PaintMessage {
  readonly requests: readonly PaintRequest[];
  readonly type: 'paint';
}

export type PainterMessage =
  // Null for a page that no picture shows as it is.
  | { readonly id: string; readonly picture: PagePicture | null; readonly type: 'painted' }
  // The painter has no page, and waits for the next requests.
  | { readonly type: 'ready' };
